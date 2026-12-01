import crypto from 'crypto';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { ApprovalStatus, EnrollmentStatus, ImportJobStatus } from '@prisma/client';
import { prisma } from '../../common/db';
import { NotFoundError, ValidationError } from '../../common/errors';
import { normalizePhoneNumber } from '../../common/phone';

export interface ParsedImportRow {
  rowNumber: number;
  rawPhone: string;
  rawName: string;
  email?: string;
  collegeRegistrationNumber?: string;
}

export async function parseImportFile(buffer: Buffer, fileName: string): Promise<ParsedImportRow[]> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.csv')) {
    const records = parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true
    }) as Array<Record<string, string>>;

    return records.map((rec, idx) => {
      const normalizedKeys: Record<string, string> = {};
      for (const [k, v] of Object.entries(rec)) {
        normalizedKeys[k.trim().toLowerCase()] = String(v ?? '').trim();
      }
      return {
        rowNumber: idx + 2,
        rawPhone:
          normalizedKeys['phone'] ||
          normalizedKeys['phone_number'] ||
          normalizedKeys['mobile'] ||
          '',
        rawName:
          normalizedKeys['full_name'] ||
          normalizedKeys['name'] ||
          normalizedKeys['student_name'] ||
          '',
        email: normalizedKeys['email'] || undefined,
        collegeRegistrationNumber:
          normalizedKeys['college_registration_number'] ||
          normalizedKeys['registration_number'] ||
          normalizedKeys['reg_no'] ||
          undefined
      };
    });
  }

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new ValidationError('XLSX workbook contains no worksheets');
    }

    const headers: string[] = [];
    const rows: ParsedImportRow[] = [];

    sheet.eachRow((row, rowNumber) => {
      const values = (row.values as unknown[]).slice(1).map((v) => String(v ?? '').trim());
      if (rowNumber === 1) {
        values.forEach((h) => headers.push(h.toLowerCase()));
        return;
      }

      const map: Record<string, string> = {};
      headers.forEach((h, i) => {
        map[h] = values[i] ?? '';
      });

      rows.push({
        rowNumber,
        rawPhone: map['phone'] || map['phone_number'] || map['mobile'] || '',
        rawName: map['full_name'] || map['name'] || map['student_name'] || '',
        email: map['email'] || undefined,
        collegeRegistrationNumber:
          map['college_registration_number'] ||
          map['registration_number'] ||
          map['reg_no'] ||
          undefined
      });
    });

    return rows;
  }

  throw new ValidationError('Unsupported file format. Upload .csv or .xlsx');
}

export async function executeBatchStudentImport(params: {
  flowdeskBatchId: string;
  fileName: string;
  buffer: Buffer;
  uploadedBy: string;
}) {
  const batch = await prisma.flowdeskBatch.findUnique({
    where: { id: params.flowdeskBatchId }
  });
  if (!batch) {
    throw new NotFoundError(`Flowdesk batch ${params.flowdeskBatchId} not found in reference cache`);
  }

  const fileChecksum = crypto
    .createHash('sha256')
    .update(params.flowdeskBatchId)
    .update(':')
    .update(params.buffer)
    .digest('hex');

  const existingJob = await prisma.batchImportJob.findUnique({
    where: { fileChecksum },
    include: { items: { orderBy: { rowNumber: 'asc' } } }
  });
  if (existingJob) {
    return { job: existingJob, idempotentReplay: true };
  }

  const rows = await parseImportFile(params.buffer, params.fileName);
  if (rows.length === 0) {
    throw new ValidationError('Import file contains zero data rows');
  }

  const job = await prisma.$transaction(async (tx) => {
    const createdJob = await tx.batchImportJob.create({
      data: {
        flowdeskBatchId: batch.id,
        fileName: params.fileName,
        fileChecksum,
        status: ImportJobStatus.PROCESSING,
        totalRows: rows.length,
        uploadedBy: params.uploadedBy
      }
    });

    let createdStudents = 0;
    let reusedStudents = 0;
    let createdEnrollments = 0;
    let failedRows = 0;

    const seenPhonesInFile = new Set<string>();

    for (const row of rows) {
      if (!row.rawName) {
        failedRows++;
        await tx.batchImportItem.create({
          data: {
            importJobId: createdJob.id,
            rowNumber: row.rowNumber,
            rawPhone: row.rawPhone,
            rawName: row.rawName,
            resolutionStatus: 'REJECTED_INVALID_NAME',
            message: 'Student name is required'
          }
        });
        continue;
      }

      let normalizedPhone: string;
      try {
        normalizedPhone = normalizePhoneNumber(row.rawPhone);
      } catch (err) {
        failedRows++;
        await tx.batchImportItem.create({
          data: {
            importJobId: createdJob.id,
            rowNumber: row.rowNumber,
            rawPhone: row.rawPhone,
            rawName: row.rawName,
            resolutionStatus: 'REJECTED_INVALID_PHONE',
            message: err instanceof Error ? err.message : 'Invalid phone'
          }
        });
        continue;
      }

      if (seenPhonesInFile.has(normalizedPhone)) {
        failedRows++;
        await tx.batchImportItem.create({
          data: {
            importJobId: createdJob.id,
            rowNumber: row.rowNumber,
            rawPhone: row.rawPhone,
            normalizedPhone,
            rawName: row.rawName,
            resolutionStatus: 'REJECTED_DUPLICATE_IN_FILE',
            message: `Duplicate phone ${normalizedPhone} within the same import file`
          }
        });
        continue;
      }
      seenPhonesInFile.add(normalizedPhone);

      let student = await tx.masterStudent.findUnique({
        where: { phoneNormalized: normalizedPhone }
      });

      if (student && student.fullName.trim().toLowerCase() !== row.rawName.trim().toLowerCase()) {
        failedRows++;
        await tx.batchImportItem.create({
          data: {
            importJobId: createdJob.id,
            rowNumber: row.rowNumber,
            rawPhone: row.rawPhone,
            normalizedPhone,
            rawName: row.rawName,
            resolutionStatus: 'REVIEW_NAME_MISMATCH',
            matchedStudentId: student.id,
            message: `Name mismatch: existing="${student.fullName}", imported="${row.rawName}". Silent overwrite prevented.`
          }
        });
        continue;
      }

      if (row.collegeRegistrationNumber) {
        const regConflict = await tx.studentEnrollment.findFirst({
          where: {
            flowdeskCollegeId: batch.collegeId,
            collegeRegistrationNumber: row.collegeRegistrationNumber
          }
        });
        if (regConflict) {
          failedRows++;
          await tx.batchImportItem.create({
            data: {
              importJobId: createdJob.id,
              rowNumber: row.rowNumber,
              rawPhone: row.rawPhone,
              normalizedPhone,
              rawName: row.rawName,
              resolutionStatus: 'REJECTED_DUPLICATE_REG_NO',
              matchedStudentId: student?.id ?? null,
              message: `College registration number ${row.collegeRegistrationNumber} already exists in college ${batch.collegeId}`
            }
          });
          continue;
        }
      }

      if (student) {
        const activeSameCollege = await tx.studentEnrollment.findMany({
          where: {
            studentId: student.id,
            flowdeskCollegeId: batch.collegeId,
            status: EnrollmentStatus.ACTIVE
          }
        });

        const sameCourseActive = activeSameCollege.find(
          (e) => e.flowdeskCourseId === batch.courseId
        );
        if (sameCourseActive) {
          failedRows++;
          await tx.batchImportItem.create({
            data: {
              importJobId: createdJob.id,
              rowNumber: row.rowNumber,
              rawPhone: row.rawPhone,
              normalizedPhone,
              rawName: row.rawName,
              resolutionStatus: 'REJECTED_DUPLICATE_ACTIVE_ENROLLMENT',
              matchedStudentId: student.id,
              message: `Student already has an active enrollment in course ${batch.courseId} at college ${batch.collegeId}`
            }
          });
          continue;
        }

        const diffCourseActive = activeSameCollege.find(
          (e) => e.flowdeskCourseId !== batch.courseId
        );
        if (diffCourseActive) {
          await tx.enrollmentApprovalRequest.create({
            data: {
              studentId: student.id,
              flowdeskCollegeId: batch.collegeId,
              flowdeskCourseId: batch.courseId,
              flowdeskBatchId: batch.id,
              collegeRegistrationNumber: row.collegeRegistrationNumber ?? null,
              reason: `Cross-course enrollment in college ${batch.collegeId} detected during batch import`,
              status: ApprovalStatus.PENDING,
              requestedBy: params.uploadedBy
            }
          });
          failedRows++;
          await tx.batchImportItem.create({
            data: {
              importJobId: createdJob.id,
              rowNumber: row.rowNumber,
              rawPhone: row.rawPhone,
              normalizedPhone,
              rawName: row.rawName,
              resolutionStatus: 'PENDING_ADMIN_APPROVAL',
              matchedStudentId: student.id,
              message: `Student has active enrollment in another course at college ${batch.collegeId}; queued for Admin approval`
            }
          });
          continue;
        }
        reusedStudents++;
      } else {
        student = await tx.masterStudent.create({
          data: {
            phoneNormalized: normalizedPhone,
            fullName: row.rawName,
            email: row.email ?? null
          }
        });
        createdStudents++;
      }

      const enrollment = await tx.studentEnrollment.create({
        data: {
          studentId: student.id,
          flowdeskCollegeId: batch.collegeId,
          flowdeskCourseId: batch.courseId,
          flowdeskBatchId: batch.id,
          collegeRegistrationNumber: row.collegeRegistrationNumber ?? null,
          status: EnrollmentStatus.ACTIVE,
          statusHistory: {
            create: {
              previousStatus: null,
              newStatus: EnrollmentStatus.ACTIVE,
              changedBy: params.uploadedBy,
              reason: `Batch import job ${createdJob.id}`
            }
          }
        }
      });
      createdEnrollments++;

      await tx.batchImportItem.create({
        data: {
          importJobId: createdJob.id,
          rowNumber: row.rowNumber,
          rawPhone: row.rawPhone,
          normalizedPhone,
          rawName: row.rawName,
          resolutionStatus: 'IMPORTED',
          matchedStudentId: student.id,
          enrollmentId: enrollment.id,
          message: 'Imported successfully'
        }
      });
    }

    const finalStatus =
      failedRows > 0 ? ImportJobStatus.COMPLETED_WITH_EXCEPTIONS : ImportJobStatus.COMPLETED;

    return tx.batchImportJob.update({
      where: { id: createdJob.id },
      data: {
        status: finalStatus,
        createdStudents,
        reusedStudents,
        createdEnrollments,
        failedRows,
        completedAt: new Date()
      },
      include: { items: { orderBy: { rowNumber: 'asc' } } }
    });
  });

  return { job, idempotentReplay: false };
}
