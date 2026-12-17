import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

const getMembership = async (userId) => {
  const membership = await prisma.hospitalUser.findUnique({
    where: { userId },
    include: { hospital: true },
  });
  if (!membership || !membership.hospital.isActive) {
    throw ApiError.forbidden("Your account is not linked to an active hospital", "HOSPITAL_MEMBERSHIP_REQUIRED");
  }
  return membership;
};

export const getHospitalProfile = async (userId) => {
  const membership = await getMembership(userId);
  const [staffCount, handoverCount] = await Promise.all([
    prisma.hospitalUser.count({ where: { hospitalId: membership.hospitalId } }),
    prisma.hospitalHandover.count({ where: { hospitalId: membership.hospitalId } }),
  ]);
  const { hospital } = membership;
  return {
    id: hospital.id, name: hospital.name, code: hospital.code,
    address: hospital.address, phone: hospital.phone, email: hospital.email,
    totalBeds: hospital.totalBeds, availableBeds: hospital.availableBeds,
    staffCount, handoverCount, staffRole: membership.staffRole,
  };
};

export const getHospitalHandovers = async (userId, status) => {
  const membership = await getMembership(userId);
  const where = { hospitalId: membership.hospitalId };
  if (status && ["PENDING", "ACCEPTED", "REJECTED", "COMPLETED"].includes(status)) where.status = status;
  const records = await prisma.hospitalHandover.findMany({
    where, orderBy: { assignedAt: "desc" }, take: 100,
    include: {
      emergency: {
        select: {
          id: true, referenceNumber: true, type: true, status: true,
          description: true, affectedCount: true, patientName: true,
          patientAge: true, patientNotes: true, reportingType: true,
          medicalInfoConsent: true, patientMedicalSnapshot: true,
          citizen: { select: { fullName: true, user: { select: { phone: true } } } },
          locations: { orderBy: { recordedAt: "desc" }, take: 1,
            select: { latitude: true, longitude: true, accuracy: true, address: true, recordedAt: true } },
          assessment: { select: { patientConscious: true, breathingNormally: true, severeBleeding: true, immediateDanger: true, additionalDetails: true } },
        },
      },
    },
  });
  return records.map(({ emergency, ...handover }) => ({
    ...handover,
    emergency: {
      id: emergency.id, referenceNumber: emergency.referenceNumber,
      type: emergency.type, status: emergency.status, description: emergency.description,
      affectedCount: emergency.affectedCount, reportingType: emergency.reportingType,
      patient: {
        name: emergency.reportingType === "SOMEONE_ELSE" ? emergency.patientName : emergency.citizen?.fullName,
        age: emergency.reportingType === "SOMEONE_ELSE" ? emergency.patientAge : null,
        notes: emergency.reportingType === "SOMEONE_ELSE" ? emergency.patientNotes : null,
        phone: emergency.reportingType === "SELF" ? emergency.citizen?.user?.phone : null,
      },
      medicalInfoConsent: emergency.medicalInfoConsent,
      medicalSnapshot: emergency.medicalInfoConsent ? emergency.patientMedicalSnapshot : null,
      assessment: emergency.assessment,
      location: emergency.locations[0] || null,
    },
  }));
};

export const updateHospitalHandover = async (userId, handoverId, status, hospitalNote) => {
  const membership = await getMembership(userId);
  if (!["ACCEPTED", "REJECTED", "COMPLETED"].includes(status)) {
    throw ApiError.badRequest("Unsupported handover status", "INVALID_HANDOVER_STATUS");
  }
  const handover = await prisma.hospitalHandover.findFirst({
    where: { id: handoverId, hospitalId: membership.hospitalId },
  });
  if (!handover) throw ApiError.notFound("Handover not found", "HANDOVER_NOT_FOUND");
  const allowed = handover.status === "PENDING"
    ? ["ACCEPTED", "REJECTED"]
    : handover.status === "ACCEPTED" ? ["COMPLETED"] : [];
  if (!allowed.includes(status)) throw ApiError.conflict("This handover cannot be moved to that status", "INVALID_HANDOVER_TRANSITION");
  return prisma.hospitalHandover.update({
    where: { id: handover.id },
    data: {
      status,
      hospitalNote: typeof hospitalNote === "string" ? hospitalNote.trim().slice(0, 1000) : handover.hospitalNote,
      respondedAt: handover.respondedAt || new Date(),
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });
};

export const updateHospitalCapacity = async (userId, totalBeds, availableBeds) => {
  const membership = await getMembership(userId);
  if (!Number.isInteger(totalBeds) || !Number.isInteger(availableBeds) || totalBeds < 0 || availableBeds < 0 || availableBeds > totalBeds || totalBeds > 100000) {
    throw ApiError.badRequest("Bed counts must be non-negative whole numbers and available beds cannot exceed total beds", "INVALID_CAPACITY");
  }
  return prisma.hospital.update({
    where: { id: membership.hospitalId },
    data: { totalBeds, availableBeds },
    select: { id: true, name: true, totalBeds: true, availableBeds: true, updatedAt: true },
  });
};
