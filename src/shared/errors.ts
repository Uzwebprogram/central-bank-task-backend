export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  CSRF_INVALID: 'CSRF_INVALID',
  FORBIDDEN: 'FORBIDDEN',
  USER_BLOCKED: 'USER_BLOCKED',
  ADMIN_ROLE_NOT_ASSIGNABLE: 'ADMIN_ROLE_NOT_ASSIGNABLE',
  CANNOT_MODIFY_SELF: 'CANNOT_MODIFY_SELF',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  ROLE_NOT_FOUND: 'ROLE_NOT_FOUND',
  NOT_FOUND: 'NOT_FOUND',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  CONFLICT: 'CONFLICT',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  IDENTITY_PROVIDER_ERROR: 'IDENTITY_PROVIDER_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "Ma'lumotlar noto'g'ri kiritilgan",
  UNAUTHORIZED: 'Tizimga kirishingiz kerak',
  INVALID_CREDENTIALS: "Email yoki parol noto'g'ri",
  SESSION_EXPIRED: 'Sessiya muddati tugadi, qaytadan kiring',
  CSRF_INVALID: "So'rov tasdiqlanmadi, sahifani yangilab qayta urinib ko'ring",
  FORBIDDEN: "Bu sahifani ko'rish uchun sizda ruxsat yo'q",
  USER_BLOCKED: 'Hisobingiz bloklangan, administratorga murojaat qiling',
  ADMIN_ROLE_NOT_ASSIGNABLE: 'ADMIN rolini biriktirib bo‘lmaydi',
  CANNOT_MODIFY_SELF: "O'zingizni o'chira, bloklay yoki rollaringizni o'zgartira olmaysiz",
  USER_NOT_FOUND: 'Foydalanuvchi topilmadi',
  ROLE_NOT_FOUND: 'Bunday rol mavjud emas',
  NOT_FOUND: 'Sahifa topilmadi',
  EMAIL_TAKEN: 'Bunday email bilan foydalanuvchi allaqachon mavjud',
  CONFLICT: "Ma'lumotlar ziddiyati",
  TOO_MANY_REQUESTS: "Juda ko'p urinish, 1 daqiqadan keyin qayta urinib ko'ring",
  IDENTITY_PROVIDER_ERROR:
    "Autentifikatsiya xizmati vaqtincha ishlamayapti, keyinroq urinib ko'ring",
  INTERNAL_ERROR: 'Serverda kutilmagan xatolik',
};
