/**
 * Base store data required for the shop to work. Safe to run repeatedly (upserts).
 * Contains NO demo products — real products are added by the owner in the admin
 * panel (or with `npm run seed:demo` for a local test catalogue).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

/**
 * Store sections, in menu order. "Бестселлеры" is not a category: it is the
 * /bestsellers page (products marked «Хит продаж» plus the best-selling ones),
 * so a product keeps its own section and can also be a bestseller.
 */
const categories = [
  { slug: "clothing", ru: "Каталог", uz: "Katalog", en: "Shop", parent: null, sort: 0 },
  { slug: "namazniki-premium", ru: "Намазники премиум", uz: "Premium namozliklar", en: "Premium prayer wear", parent: "clothing", sort: 1 },
  { slug: "namazniki", ru: "Намазники", uz: "Namozliklar", en: "Prayer wear", parent: "clothing", sort: 2 },
  { slug: "sport", ru: "Спортивные костюмы", uz: "Sport kostyumlari", en: "Tracksuits", parent: "clothing", sort: 3 },
  { slug: "basic", ru: "Базовые (Basic)", uz: "Bazaviy (Basic)", en: "Basics", parent: "clothing", sort: 4 },
  { slug: "nikah", ru: "Платья для никяха", uz: "Nikoh ko‘ylaklari", en: "Nikah dresses", parent: "clothing", sort: 5 },
  { slug: "abayas", ru: "Абаи", uz: "Abayalar", en: "Abayas", parent: "clothing", sort: 6 },
  { slug: "headwear", ru: "Головные уборы", uz: "Bosh kiyimlar", en: "Headwear", parent: "clothing", sort: 7 },
  { slug: "mother-daughter", ru: "Мама & Дочь", uz: "Ona & Qiz", en: "Mother & Daughter", parent: "clothing", sort: 8 },
];

const colors = [
  ["BLK", "Чёрный", "Qora", "Black", "#151413"],
  ["WHT", "Белый", "Oq", "White", "#f7f5f0"],
  ["MLK", "Молочный", "Sutrang", "Milk", "#efe6d8"],
  ["BEI", "Бежевый", "Bej", "Beige", "#d8c6ae"],
  ["TAU", "Тауп", "Taup", "Taupe", "#8a7a69"],
  ["BRN", "Коричневый", "Jigarrang", "Brown", "#5b4232"],
  ["OLV", "Оливковый", "Zaytun", "Olive", "#6b6a45"],
  ["NAV", "Тёмно-синий", "To‘q ko‘k", "Navy", "#1f2a44"],
  ["GRY", "Серый", "Kulrang", "Grey", "#9a958e"],
  ["PNK", "Пудровый", "Pudra", "Powder pink", "#e3c4c0"],
] as const;

const sizes = [
  ["XS", "XS"], ["S", "S"], ["M", "M"], ["L", "L"], ["XL", "XL"], ["XXL", "XXL"],
  ["ONE", "Единый размер|Yagona o‘lcham|One size"],
] as const;

const uzRegions = [
  ["Ташкент", "Toshkent", "Tashkent", 25000, 1, 2],
  ["Ташкентская область", "Toshkent viloyati", "Tashkent Region", 30000, 1, 3],
  ["Андижанская область", "Andijon viloyati", "Andijan Region", 40000, 2, 4],
  ["Бухарская область", "Buxoro viloyati", "Bukhara Region", 40000, 2, 4],
  ["Джизакская область", "Jizzax viloyati", "Jizzakh Region", 40000, 2, 4],
  ["Кашкадарьинская область", "Qashqadaryo viloyati", "Kashkadarya Region", 40000, 2, 5],
  ["Навоийская область", "Navoiy viloyati", "Navoi Region", 40000, 2, 5],
  ["Наманганская область", "Namangan viloyati", "Namangan Region", 40000, 2, 4],
  ["Самаркандская область", "Samarqand viloyati", "Samarkand Region", 40000, 2, 4],
  ["Сурхандарьинская область", "Surxondaryo viloyati", "Surkhandarya Region", 45000, 3, 5],
  ["Сырдарьинская область", "Sirdaryo viloyati", "Syrdarya Region", 40000, 2, 4],
  ["Ферганская область", "Farg‘ona viloyati", "Fergana Region", 40000, 2, 4],
  ["Хорезмская область", "Xorazm viloyati", "Khorezm Region", 45000, 3, 5],
  ["Республика Каракалпакстан", "Qoraqalpog‘iston Respublikasi", "Republic of Karakalpakstan", 50000, 3, 6],
] as const;

// International destinations are prepared but DISABLED until the owner confirms delivery terms.
const countries = [
  ["KZ", "Казахстан", "Qozog‘iston", "Kazakhstan", "7"],
  ["KG", "Кыргызстан", "Qirg‘iziston", "Kyrgyzstan", "996"],
  ["TJ", "Таджикистан", "Tojikiston", "Tajikistan", "992"],
  ["RU", "Россия", "Rossiya", "Russia", "7"],
  ["TR", "Турция", "Turkiya", "Türkiye", "90"],
  ["AE", "ОАЭ", "BAA", "United Arab Emirates", "971"],
] as const;

const pages: Record<string, [string, string, string, string, string, string]> = {
  delivery: [
    "Доставка и оплата", "Yetkazib berish va to‘lov", "Delivery & payment",
    "## Как оформить заказ\n\nДобавьте товары в корзину и оформите заказ — регистрация не обязательна. После оформления вы получите номер заказа и перейдёте в Telegram к менеджеру @nadisosman.\n\n## Оплата\n\nМенеджер пришлёт доступные способы оплаты: Visa и другие банковские карты, банковский перевод и другие доступные способы. После оплаты отправьте чек или скриншот в тот же чат. Заказ считается оплаченным только после того, как мы подтвердим фактическое поступление средств.\n\n## Доставка\n\nДоставляем по всему Узбекистану. Стоимость и сроки зависят от региона и показываются при оформлении заказа. Неоплаченные заказы резервируются на ограниченное время.",
    "## Buyurtma berish\n\nMahsulotlarni savatga qo‘shing va buyurtma bering — ro‘yxatdan o‘tish shart emas. Shundan so‘ng buyurtma raqamini olasiz va Telegramda @nadisosman menejeriga o‘tasiz.\n\n## To‘lov\n\nMenejer mavjud to‘lov usullarini yuboradi: Visa va boshqa bank kartalari, bank o‘tkazmasi va boshqalar. To‘lovdan so‘ng chek yoki skrinshotni shu chatga yuboring. Buyurtma faqat mablag‘ tushgani tasdiqlangandan keyin to‘langan hisoblanadi.\n\n## Yetkazib berish\n\nButun O‘zbekiston bo‘ylab yetkazib beramiz. Narx va muddat hududga bog‘liq va rasmiylashtirishda ko‘rsatiladi.",
    "## How to order\n\nAdd items to your bag and check out — no registration required. You will receive an order number and go to our manager @nadisosman on Telegram.\n\n## Payment\n\nThe manager will send the available payment methods: Visa and other bank cards, bank transfer and more. After paying, send the receipt or a screenshot to the same chat. An order counts as paid only after we confirm the money has actually arrived.\n\n## Delivery\n\nWe deliver across Uzbekistan. Cost and timing depend on the region and are shown at checkout.",
  ],
  returns: [
    "Обмен и возврат", "Almashtirish va qaytarish", "Exchanges & returns",
    "Условия обмена и возврата уточняются владельцем магазина. Отредактируйте этот текст в админ-панели: Content → page.returns.",
    "Almashtirish va qaytarish shartlari do‘kon egasi tomonidan belgilanadi. Ushbu matnni admin paneldan tahrirlang: Content → page.returns.",
    "Exchange and return terms are set by the store owner. Edit this text in the admin panel: Content → page.returns.",
  ],
  privacy: [
    "Политика конфиденциальности", "Maxfiylik siyosati", "Privacy policy",
    "Мы обрабатываем только данные, необходимые для выполнения заказа: имя, телефон, адрес доставки и, по желанию, e-mail. Данные банковских карт на сайте не вводятся и не хранятся. Рассылки отправляются только с вашего согласия.\n\nПолный текст политики должен быть утверждён владельцем магазина и размещён в админ-панели (Content → page.privacy).",
    "Biz faqat buyurtmani bajarish uchun zarur ma’lumotlarni qayta ishlaymiz: ism, telefon, manzil va ixtiyoriy e-mail. Bank karta ma’lumotlari saytda kiritilmaydi va saqlanmaydi. Xabarnomalar faqat roziligingiz bilan yuboriladi.",
    "We only process data needed to fulfil your order: name, phone, delivery address and, optionally, e-mail. Card details are never entered or stored on this site. Newsletters are sent only with your consent.",
  ],
  terms: [
    "Публичная оферта", "Ommaviy oferta", "Terms of sale",
    "Текст публичной оферты должен быть подготовлен и утверждён владельцем магазина (юридические реквизиты, условия продажи). Разместите его в админ-панели: Content → page.terms.",
    "Ommaviy oferta matni do‘kon egasi tomonidan tayyorlanishi va tasdiqlanishi kerak. Uni admin panelda joylashtiring: Content → page.terms.",
    "The terms of sale must be prepared and approved by the store owner. Publish them in the admin panel: Content → page.terms.",
  ],
  about: [
    "О бренде", "Brend haqida", "About the brand",
    "NADISOSMAN — бренд женской modest-одежды из Узбекистана. Мы создаём закрытые, элегантные и удобные вещи для повседневной жизни, праздников и намаза.",
    "NADISOSMAN — O‘zbekistondagi ayollar modest kiyimlari brendi. Biz kundalik hayot, bayramlar va namoz uchun yopiq, nafis va qulay kiyimlar yaratamiz.",
    "NADISOSMAN is a modest womenswear brand from Uzbekistan. We create covered, elegant and comfortable pieces for everyday life, celebrations and prayer.",
  ],
  contacts: [
    "Контакты", "Kontaktlar", "Contacts",
    "Telegram: @nadisosman — https://t.me/nadisosman\n\nОтвечаем на вопросы о размерах, наличии, оплате и доставке.",
    "Telegram: @nadisosman — https://t.me/nadisosman\n\nO‘lcham, mavjudlik, to‘lov va yetkazib berish bo‘yicha savollarga javob beramiz.",
    "Telegram: @nadisosman — https://t.me/nadisosman\n\nWe answer questions about sizes, availability, payment and delivery.",
  ],
};

async function main() {
  const ids = new Map<string, string>();
  for (const c of categories) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      create: { slug: c.slug, nameRu: c.ru, nameUz: c.uz, nameEn: c.en, sortOrder: c.sort, parentId: c.parent ? ids.get(c.parent) : null },
      update: {},
    });
    ids.set(c.slug, row.id);
  }
  for (const [i, [code, ru, uz, en, hex]] of colors.entries()) {
    await prisma.color.upsert({ where: { code }, create: { code, nameRu: ru, nameUz: uz, nameEn: en, hex, sortOrder: i }, update: {} });
  }
  for (const [i, [code, label]] of sizes.entries()) {
    const [ru, uz, en] = label.includes("|") ? label.split("|") : [label, label, label];
    await prisma.size.upsert({ where: { code }, create: { code, labelRu: ru, labelUz: uz, labelEn: en, sortOrder: i }, update: {} });
  }
  await prisma.shippingCountry.upsert({
    where: { code: "UZ" },
    create: { code: "UZ", nameRu: "Узбекистан", nameUz: "O‘zbekiston", nameEn: "Uzbekistan", phoneCode: "998", isActive: true, price: 40000, freeFrom: 1_500_000, etaMinDays: 1, etaMaxDays: 5, sortOrder: 0 },
    update: {},
  });
  if ((await prisma.shippingRegion.count({ where: { countryCode: "UZ" } })) === 0) {
    await prisma.shippingRegion.createMany({
      data: uzRegions.map(([ru, uz, en, price, min, max], i) => ({ countryCode: "UZ", nameRu: ru, nameUz: uz, nameEn: en, price, etaMinDays: min, etaMaxDays: max, sortOrder: i })),
    });
  }
  for (const [i, [code, ru, uz, en, phone]] of countries.entries()) {
    await prisma.shippingCountry.upsert({
      where: { code },
      create: { code, nameRu: ru, nameUz: uz, nameEn: en, phoneCode: phone, isActive: false, price: 0, etaMinDays: 5, etaMaxDays: 14, sortOrder: i + 1 },
      update: {},
    });
  }
  for (const [key, [tRu, tUz, tEn, bRu, bUz, bEn]] of Object.entries(pages)) {
    await prisma.contentBlock.upsert({ where: { key: `page.${key}.title` }, create: { key: `page.${key}.title`, valueRu: tRu, valueUz: tUz, valueEn: tEn }, update: {} });
    await prisma.contentBlock.upsert({ where: { key: `page.${key}` }, create: { key: `page.${key}`, valueRu: bRu, valueUz: bUz, valueEn: bEn }, update: {} });
  }

  const email = process.env.OWNER_EMAIL?.toLowerCase().trim();
  const password = process.env.OWNER_PASSWORD;
  if (email && password) {
    if (password.length < 10) throw new Error("OWNER_PASSWORD must be at least 10 characters");
    const existing = await prisma.staffUser.findUnique({ where: { email } });
    if (!existing) {
      await prisma.staffUser.create({ data: { email, name: process.env.OWNER_NAME || "Owner", role: "OWNER", passwordHash: await bcrypt.hash(password, 12) } });
      console.log(`Owner account created: ${email}`);
    } else console.log(`Owner account already exists: ${email}`);
  } else {
    console.log("OWNER_EMAIL / OWNER_PASSWORD not set — no owner account created.");
  }
  console.log("Base data seeded.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
