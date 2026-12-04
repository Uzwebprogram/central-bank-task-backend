export const VALIDATION_MESSAGES = {
  firstName: {
    required: 'Ismni kiriting',
    length: "Ism 2 dan 50 tagacha belgidan iborat bo'lishi kerak",
    pattern: "Ism faqat harflardan iborat bo'lishi kerak",
  },
  lastName: {
    required: 'Familiyani kiriting',
    length: "Familiya 2 dan 50 tagacha belgidan iborat bo'lishi kerak",
    pattern: "Familiya faqat harflardan iborat bo'lishi kerak",
  },
  email: {
    required: 'Emailni kiriting',
    pattern: "Email noto'g'ri formatda. Masalan: example@gmail.com",
  },
  password: {
    required: 'Parolni kiriting',
    pattern: "Parol kamida 8 belgi, 1 ta katta harf va 1 ta maxsus belgidan iborat bo'lishi kerak",
    rules: {
      length: '8 dan 64 tagacha belgi',
      uppercase: 'Kamida 1 ta katta harf (A–Z)',
      special: 'Kamida 1 ta maxsus belgi (!@#$%^&* va h.k.)',
      noSpaces: "Bo'sh joy bo'lmasligi kerak",
    },
  },
  roles: {
    required: 'Kamida bitta rol tanlang',
  },
} as const;
