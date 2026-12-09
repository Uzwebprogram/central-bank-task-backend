import { RoleCode } from '../../shared';

export const ROLES = [
  {
    code: RoleCode.ADMIN,
    name: 'Administrator',
    description: 'Foydalanuvchilar va rollarni boshqaradi. Faqat seed orqali beriladi.',
    isSystem: true,
  },
  {
    code: RoleCode.PAYMENT,
    name: "To'lovlar",
    description: "To'lovlar sahifasi, filtrlar va jami summalar statistikasini ko'radi.",
    isSystem: false,
  },
  {
    code: RoleCode.REPORTS,
    name: 'Hisobotlar',
    description: "Oylik ko'rsatkichlar grafigi va hisobotlar ro'yxatini ko'radi.",
    isSystem: false,
  },
] as const;

export interface DemoUser {
  firstName: string;
  lastName: string;
  email: string;
  roles: RoleCode[];
  active: boolean;
}

export const DEMO_USERS: DemoUser[] = [
  {
    firstName: 'Aziz',
    lastName: 'Karimov',
    email: 'aziz.karimov@bank.uz',
    roles: ['PAYMENT'],
    active: true,
  },
  {
    firstName: 'Dilnoza',
    lastName: 'Yusupova',
    email: 'dilnoza.yusupova@bank.uz',
    roles: ['REPORTS'],
    active: true,
  },
  {
    firstName: 'Sardor',
    lastName: 'Toshmatov',
    email: 'sardor.t@bank.uz',
    roles: ['PAYMENT', 'REPORTS'],
    active: true,
  },
  {
    firstName: 'O‘tkir',
    lastName: 'Nazarov',
    email: 'otkir.nazarov@bank.uz',
    roles: ['PAYMENT'],
    active: true,
  },
  {
    firstName: 'Malika',
    lastName: 'Ergasheva',
    email: 'malika.e@bank.uz',
    roles: ['REPORTS'],
    active: true,
  },
  {
    firstName: 'Abdul-Aziz',
    lastName: 'Qodirov',
    email: 'abdulaziz.q@bank.uz',
    roles: ['PAYMENT'],
    active: false,
  },
  {
    firstName: 'Nilufar',
    lastName: 'Saidova',
    email: 'nilufar.s@bank.uz',
    roles: ['REPORTS'],
    active: true,
  },
  {
    firstName: 'Jasur',
    lastName: 'Mirzayev',
    email: 'jasur.m@bank.uz',
    roles: ['PAYMENT'],
    active: false,
  },
  {
    firstName: 'Kamola',
    lastName: 'Xasanova',
    email: 'kamola.x@bank.uz',
    roles: ['PAYMENT', 'REPORTS'],
    active: true,
  },
  {
    firstName: 'Bekzod',
    lastName: 'Aliyev',
    email: 'bekzod.a@bank.uz',
    roles: ['REPORTS'],
    active: true,
  },
];

const PAYERS = [
  '"Agro Invest" AJ',
  '"Samarqand Textile" MChJ',
  '"Toshkent Logistika" MChJ',
  '"Navoiy Qurilish" AJ',
  '"Farg‘ona Meva" MChJ',
  'Bekzod Aliyev',
  'Nilufar Saidova',
  'Kamola Xasanova',
  'Jahongir Ismoilov',
  'Shahnoza Rasulova',
  'Otabek Yo‘ldoshev',
  'Gulnora Abdullayeva',
];

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MockPayment {
  reference: string;
  payerName: string;
  amount: number;
  method: 'CARD' | 'TRANSFER' | 'CASH';
  status: 'SUCCESS' | 'PENDING' | 'CANCELLED';
  createdAt: Date;
}

export function buildPayments(
  count = 150,
  until = new Date('2026-12-03T18:00:00+05:00'),
): MockPayment[] {
  const rand = mulberry32(2026);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;
  return Array.from({ length: count }, (_, i) => {
    const payerName = pick(PAYERS);
    const isCompany = payerName.includes('"');
    const method = isCompany ? 'TRANSFER' : pick(['CARD', 'CARD', 'CASH'] as const);
    const base = isCompany ? 5_000_000 + rand() * 120_000_000 : 150_000 + rand() * 9_000_000;
    const roll = rand();
    return {
      reference: `PAY-2026-${String(count - i).padStart(4, '0')}`,
      payerName,
      amount: Math.round(base / 1000) * 1000,
      method,
      status: roll < 0.78 ? 'SUCCESS' : roll < 0.9 ? 'PENDING' : 'CANCELLED',
      createdAt: new Date(until.getTime() - i * (5 + rand() * 9) * 3_600_000),
    };
  });
}

export function buildPaymentHistory(
  until: Date,
  from = new Date('2024-12-01T09:00:00+05:00'),
): MockPayment[] {
  const rand = mulberry32(1991);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;
  const rows: MockPayment[] = [];
  for (let t = until.getTime() - (4 + rand() * 6) * 3_600_000; t > from.getTime();) {
    const payerName = pick(PAYERS);
    const isCompany = payerName.includes('"');
    const method = isCompany ? 'TRANSFER' : pick(['CARD', 'CARD', 'CASH'] as const);
    const base = isCompany ? 5_000_000 + rand() * 90_000_000 : 150_000 + rand() * 8_000_000;
    const roll = rand();
    rows.push({
      reference: `PAY-H-${String(rows.length + 1).padStart(5, '0')}`,
      payerName,
      amount: Math.round(base / 1000) * 1000,
      method,
      status: roll < 0.8 ? 'SUCCESS' : roll < 0.9 ? 'PENDING' : 'CANCELLED',
      createdAt: new Date(t),
    });
    t -= (4 + rand() * 8) * 3_600_000;
  }
  return rows;
}

export interface MockReport {
  title: string;
  type: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  periodFrom: string;
  periodTo: string;
  total: number;
  unit: 'UZS' | 'COUNT';
  createdAt: string;
}

const MONTH_NAMES = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
];
const MONTHLY_REVENUE_MLN = [1620, 1780, 2010, 1890, 2240, 2405, 2180, 2360, 2520, 2690, 2873.4];

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function buildReports(): MockReport[] {
  const rand = mulberry32(11);
  const reports: MockReport[] = [];
  MONTHLY_REVENUE_MLN.forEach((mln, idx) => {
    const m = idx + 1;
    const from = iso(2026, m, 1);
    const to = iso(2026, m, lastDay(2026, m));
    const created = m === 12 ? iso(2027, 1, 1) : iso(2026, m + 1, 1);
    const name = MONTH_NAMES[idx] ?? '';
    reports.push(
      {
        title: `${name} oylik tushum hisoboti`,
        type: 'MONTHLY',
        periodFrom: from,
        periodTo: to,
        total: mln * 1_000_000,
        unit: 'UZS',
        createdAt: created,
      },
      {
        title: `${name}: to'lov usullari tahlili`,
        type: 'MONTHLY',
        periodFrom: from,
        periodTo: to,
        total: 120 + Math.round(rand() * 60),
        unit: 'COUNT',
        createdAt: created,
      },
      {
        title: `${name}: bekor qilingan to‘lovlar`,
        type: 'MONTHLY',
        periodFrom: from,
        periodTo: to,
        total: 5 + Math.round(rand() * 14),
        unit: 'COUNT',
        createdAt: created,
      },
    );
  });
  const quarters: [string, number, number][] = [
    ['I', 1, 3],
    ['II', 4, 6],
    ['III', 7, 9],
  ];
  for (const [label, start, end] of quarters) {
    const total = MONTHLY_REVENUE_MLN.slice(start - 1, end).reduce((a, b) => a + b, 0);
    reports.push({
      title: `${label} chorak yakuniy hisobot`,
      type: 'QUARTERLY',
      periodFrom: iso(2026, start, 1),
      periodTo: iso(2026, end, lastDay(2026, end)),
      total: Math.round(total * 10) * 100_000,
      unit: 'UZS',
      createdAt: iso(2026, end + 1, 3),
    });
  }
  reports.push({
    title: '2025-yil yillik hisoboti',
    type: 'YEARLY',
    periodFrom: '2025-01-01',
    periodTo: '2025-12-31',
    total: 21_480_600_000,
    unit: 'UZS',
    createdAt: '2026-01-10',
  });
  return reports;
}
