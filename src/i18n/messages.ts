import { ERROR_MESSAGES, VALIDATION_MESSAGES, type ErrorCode } from '../shared';

export const LANGUAGES = ['uz', 'ru', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'uz';

type Dictionary = {
  errors: Record<ErrorCode, string>;
  validation: {
    [K in keyof typeof VALIDATION_MESSAGES]: K extends 'password'
      ? {
          required: string;
          pattern: string;
          rules: Record<keyof typeof VALIDATION_MESSAGES.password.rules, string>;
        }
      : { [P in keyof (typeof VALIDATION_MESSAGES)[K]]: string };
  } & {
    invalid: string;
    page: string;
    limit: string;
    order: string;
    uuid: string;
    enum: string;
    date: string;
    boolean: string;
    year: string;
  };
  messages: {
    userCreated: string;
    userUpdated: string;
    userBlocked: string;
    userActivated: string;
    userDeleted: string;
    sessionsRevoked: string;
    loggedOut: string;
  };
};

const uz: Dictionary = {
  errors: ERROR_MESSAGES,
  validation: {
    ...VALIDATION_MESSAGES,
    invalid: "Noto'g'ri qiymat",
    page: "page 1 dan katta butun son bo'lishi kerak",
    limit: "limit 1 dan 100 gacha butun son bo'lishi kerak",
    order: "order faqat asc yoki desc bo'lishi mumkin",
    uuid: "Identifikator noto'g'ri formatda",
    enum: 'Ruxsat etilmagan qiymat',
    date: "Sana YYYY-MM-DD formatida bo'lishi kerak",
    boolean: "Qiymat true yoki false bo'lishi kerak",
    year: "Yil noto'g'ri",
  },
  messages: {
    userCreated: "Foydalanuvchi qo'shildi",
    userUpdated: "O'zgarishlar saqlandi",
    userBlocked: 'Foydalanuvchi bloklandi',
    userActivated: 'Foydalanuvchi faollashtirildi',
    userDeleted: "Foydalanuvchi o'chirildi",
    sessionsRevoked: 'Boshqa sessiyalar yopildi',
    loggedOut: 'Tizimdan chiqdingiz',
  },
};

const ru: Dictionary = {
  errors: {
    VALIDATION_ERROR: 'Данные введены неверно',
    UNAUTHORIZED: 'Необходимо войти в систему',
    INVALID_CREDENTIALS: 'Неверный email или пароль',
    SESSION_EXPIRED: 'Сессия истекла, войдите снова',
    CSRF_INVALID: 'Запрос не подтверждён, обновите страницу и повторите',
    FORBIDDEN: 'У вас нет прав на это действие',
    USER_BLOCKED: 'Ваш аккаунт заблокирован, обратитесь к администратору',
    ADMIN_ROLE_NOT_ASSIGNABLE: 'Роль ADMIN назначить нельзя',
    CANNOT_MODIFY_SELF: 'Нельзя удалить, заблокировать себя или изменить свои роли',
    USER_NOT_FOUND: 'Пользователь не найден',
    ROLE_NOT_FOUND: 'Такой роли не существует',
    NOT_FOUND: 'Не найдено',
    EMAIL_TAKEN: 'Пользователь с таким email уже существует',
    CONFLICT: 'Конфликт данных',
    TOO_MANY_REQUESTS: 'Слишком много попыток, повторите через минуту',
    IDENTITY_PROVIDER_ERROR: 'Сервис аутентификации временно недоступен, попробуйте позже',
    INTERNAL_ERROR: 'Непредвиденная ошибка сервера',
  },
  validation: {
    firstName: {
      required: 'Введите имя',
      length: 'Имя должно содержать от 2 до 50 символов',
      pattern: 'Имя может содержать только буквы, апостроф и дефис',
    },
    lastName: {
      required: 'Введите фамилию',
      length: 'Фамилия должна содержать от 2 до 50 символов',
      pattern: 'Фамилия может содержать только буквы, апостроф и дефис',
    },
    email: {
      required: 'Введите email',
      pattern: 'Неверный формат email. Например: example@gmail.com',
    },
    password: {
      required: 'Введите пароль',
      pattern: 'Пароль: минимум 8 символов, 1 заглавная буква и 1 спецсимвол',
      rules: {
        length: 'От 8 до 64 символов',
        uppercase: 'Минимум 1 заглавная буква (A–Z)',
        special: 'Минимум 1 спецсимвол (!@#$%^&* и т.д.)',
        noSpaces: 'Без пробелов',
      },
    },
    roles: { required: 'Выберите хотя бы одну роль' },
    invalid: 'Неверное значение',
    page: 'page должен быть целым числом от 1',
    limit: 'limit должен быть целым числом от 1 до 100',
    order: 'order может быть только asc или desc',
    uuid: 'Неверный формат идентификатора',
    enum: 'Недопустимое значение',
    date: 'Дата должна быть в формате YYYY-MM-DD',
    boolean: 'Значение должно быть true или false',
    year: 'Неверный год',
  },
  messages: {
    userCreated: 'Пользователь добавлен',
    userUpdated: 'Изменения сохранены',
    userBlocked: 'Пользователь заблокирован',
    userActivated: 'Пользователь активирован',
    userDeleted: 'Пользователь удалён',
    sessionsRevoked: 'Другие сессии закрыты',
    loggedOut: 'Вы вышли из системы',
  },
};

const en: Dictionary = {
  errors: {
    VALIDATION_ERROR: 'Some fields are invalid',
    UNAUTHORIZED: 'You need to sign in',
    INVALID_CREDENTIALS: 'Wrong email or password',
    SESSION_EXPIRED: 'Your session has expired, please sign in again',
    CSRF_INVALID: 'Request could not be verified, reload the page and try again',
    FORBIDDEN: "You don't have permission for this action",
    USER_BLOCKED: 'Your account is blocked, contact an administrator',
    ADMIN_ROLE_NOT_ASSIGNABLE: "The ADMIN role can't be assigned",
    CANNOT_MODIFY_SELF: "You can't delete, block or change roles of yourself",
    USER_NOT_FOUND: 'User not found',
    ROLE_NOT_FOUND: 'No such role',
    NOT_FOUND: 'Not found',
    EMAIL_TAKEN: 'A user with this email already exists',
    CONFLICT: 'Data conflict',
    TOO_MANY_REQUESTS: 'Too many attempts, try again in a minute',
    IDENTITY_PROVIDER_ERROR: 'The identity service is temporarily unavailable, try again later',
    INTERNAL_ERROR: 'Unexpected server error',
  },
  validation: {
    firstName: {
      required: 'Enter the first name',
      length: 'First name must be 2 to 50 characters',
      pattern: 'First name may contain only letters, apostrophes and hyphens',
    },
    lastName: {
      required: 'Enter the last name',
      length: 'Last name must be 2 to 50 characters',
      pattern: 'Last name may contain only letters, apostrophes and hyphens',
    },
    email: {
      required: 'Enter the email',
      pattern: 'Invalid email format. Example: example@gmail.com',
    },
    password: {
      required: 'Enter the password',
      pattern: 'Password needs at least 8 characters, 1 uppercase letter and 1 special character',
      rules: {
        length: '8 to 64 characters',
        uppercase: 'At least 1 uppercase letter (A–Z)',
        special: 'At least 1 special character (!@#$%^&* etc.)',
        noSpaces: 'No spaces',
      },
    },
    roles: { required: 'Pick at least one role' },
    invalid: 'Invalid value',
    page: 'page must be an integer starting from 1',
    limit: 'limit must be an integer from 1 to 100',
    order: 'order must be asc or desc',
    uuid: 'Invalid identifier format',
    enum: 'Value is not allowed',
    date: 'Date must be in YYYY-MM-DD format',
    boolean: 'Value must be true or false',
    year: 'Invalid year',
  },
  messages: {
    userCreated: 'User added',
    userUpdated: 'Changes saved',
    userBlocked: 'User blocked',
    userActivated: 'User activated',
    userDeleted: 'User deleted',
    sessionsRevoked: 'Other sessions closed',
    loggedOut: 'You have signed out',
  },
};

export const DICTIONARIES: Record<Language, Dictionary> = { uz, ru, en };
