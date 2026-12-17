import prisma from "../src/config/prisma.js";

const articles = [
  {
    title: "First Aid: Stay Safe and Check the Scene",
    language: "en",
    category: "FIRST_AID",
    summary: "Protect yourself and others before approaching an injured person.",
    content: `1. Check the area for traffic, fire, electricity, violence, or other danger.
2. Do not enter an unsafe area. Move to a safe place and call Rescue 1122 (Pakistan).
3. If it is safe, approach the person and check whether they respond.
4. Ask someone nearby to call 1122 and, if possible, bring an emergency first-aid kit.
5. Do not give an unconscious person food, drink, or medicine.
6. Follow the emergency operator's instructions. Do not delay calling for help.`,
    source: "RESCUE-IQ educational content",
  },
  {
    title: "First Aid: Severe Bleeding",
    language: "en",
    category: "FIRST_AID",
    summary: "Basic actions to take while emergency help is on the way.",
    content: `1. Call Rescue 1122 immediately, or ask another person to call.
2. If available, use disposable gloves or another barrier to avoid direct contact with blood.
3. Apply firm, steady direct pressure to the wound with clean cloth or gauze.
4. If the cloth becomes soaked, keep pressure on the wound and add more material on top. Do not repeatedly lift the first layer to check.
5. Do not remove an embedded object. Apply pressure around it and wait for trained responders.
6. Keep the person still and warm. Watch their breathing and responsiveness.
7. Follow the 1122 operator's instructions.`,
    source: "RESCUE-IQ educational content",
  },
  {
    title: "Road Accident: What Bystanders Should Do",
    language: "en",
    category: "EMERGENCY_GUIDE",
    summary: "Keep the scene safe and provide clear information to emergency responders.",
    content: `1. Stop at a safe distance. Watch for moving traffic, fire, fuel leaks, and damaged electrical lines.
2. Call Rescue 1122 and give the exact location, nearby landmarks, and the number of people who may be injured.
3. Ask someone to warn approaching traffic only if it can be done safely.
4. Do not move an injured person unless there is an immediate danger, such as fire.
5. Do not remove a helmet or pull an injured person upright.
6. Do not give food, drink, or medication.
7. Stay nearby at a safe location and guide the ambulance when it arrives.`,
    source: "RESCUE-IQ educational content",
  },
  {
    title: "Fire Safety: Get Out and Stay Out",
    language: "en",
    category: "SAFETY_TIPS",
    summary: "Prioritize evacuation and call emergency services from a safe place.",
    content: `1. Alert people nearby and leave the building using the safest available exit.
2. Do not use lifts. Use stairs and stay low if there is smoke.
3. Do not stop to collect belongings.
4. Close doors behind you if it is safe to do so, but do not lock them.
5. Once outside, move away from the building and call Rescue 1122.
6. Never re-enter a burning or smoke-filled building.
7. If your clothes catch fire: stop, drop, and roll. Cover your face if possible.`,
    source: "RESCUE-IQ educational content",
  },
  {
    title: "ابتدائی طبی امداد: پہلے جگہ کو محفوظ دیکھیں",
    language: "ur",
    category: "FIRST_AID",
    summary: "زخمی شخص کے قریب جانے سے پہلے اپنی اور دوسروں کی حفاظت یقینی بنائیں۔",
    content: `1۔ پہلے دیکھیں کہ وہاں ٹریفک، آگ، بجلی، تشدد یا کوئی اور خطرہ تو موجود نہیں۔
2۔ غیر محفوظ جگہ میں داخل نہ ہوں۔ محفوظ مقام پر جا کر ریسکیو 1122 کو کال کریں۔
3۔ اگر جگہ محفوظ ہو تو زخمی شخص کے قریب جا کر دیکھیں کہ وہ جواب دے رہا ہے یا نہیں۔
4۔ کسی دوسرے شخص سے 1122 پر کال کرنے اور فرسٹ ایڈ کٹ لانے کو کہیں۔
5۔ بے ہوش شخص کو کھانے، پینے یا دوا دینے کی کوشش نہ کریں۔
6۔ ایمرجنسی آپریٹر کی ہدایات پر عمل کریں اور مدد بلانے میں تاخیر نہ کریں۔`,
    source: "RESCUE-IQ تعلیمی مواد",
  },
  {
    title: "ابتدائی طبی امداد: زیادہ خون بہنا",
    language: "ur",
    category: "FIRST_AID",
    summary: "ایمرجنسی مدد پہنچنے تک خون بہنے کی صورت میں بنیادی اقدامات۔",
    content: `1۔ فوراً ریسکیو 1122 کو کال کریں یا کسی دوسرے شخص سے کال کروائیں۔
2۔ اگر دستیاب ہوں تو دستانے یا کوئی صاف حفاظتی رکاوٹ استعمال کریں۔
3۔ زخم پر صاف کپڑے یا گاز سے مسلسل اور مضبوط دباؤ ڈالیں۔
4۔ کپڑا خون سے بھیگ جائے تو پہلے کپڑے کو اٹھائے بغیر اس کے اوپر مزید کپڑا رکھیں اور دباؤ جاری رکھیں۔
5۔ زخم میں پھنسی ہوئی چیز نہ نکالیں۔ اس کے اردگرد دباؤ ڈالیں۔
6۔ زخمی شخص کو پرسکون اور گرم رکھیں اور اس کی سانس اور ہوش پر نظر رکھیں۔
7۔ 1122 آپریٹر کی ہدایات پر عمل کریں۔`,
    source: "RESCUE-IQ تعلیمی مواد",
  },
  {
    title: "ٹریفک حادثہ: موقع پر موجود افراد کیا کریں؟",
    language: "ur",
    category: "EMERGENCY_GUIDE",
    summary: "حادثے کی جگہ محفوظ رکھیں اور ریسکیو اہلکاروں کو درست معلومات دیں۔",
    content: `1۔ محفوظ فاصلے پر رکیں اور چلتی ٹریفک، آگ، ایندھن کے رساؤ یا بجلی کی تاروں سے محتاط رہیں۔
2۔ ریسکیو 1122 کو کال کر کے درست مقام، قریبی نشانی اور زخمی افراد کی تعداد بتائیں۔
3۔ کسی شخص کو صرف اسی صورت میں ٹریفک خبردار کرنے کو کہیں جب یہ محفوظ ہو۔
4۔ زخمی شخص کو نہ ہلائیں، سوائے اس صورت میں جب آگ جیسے فوری خطرے سے بچانا ضروری ہو۔
5۔ ہیلمٹ نہ اتاریں اور زخمی شخص کو زبردستی نہ بٹھائیں۔
6۔ زخمی کو کھانا، پانی یا دوا نہ دیں۔
7۔ محفوظ مقام پر رہیں اور ایمبولینس کے پہنچنے پر عملے کی رہنمائی کریں۔`,
    source: "RESCUE-IQ تعلیمی مواد",
  },
  {
    title: "آگ سے حفاظت: باہر نکلیں اور واپس نہ جائیں",
    language: "ur",
    category: "SAFETY_TIPS",
    summary: "آگ لگنے پر عمارت سے نکلیں اور محفوظ مقام سے ایمرجنسی سروس کو کال کریں۔",
    content: `1۔ قریبی افراد کو خبردار کریں اور محفوظ راستے سے عمارت سے باہر نکلیں۔
2۔ لفٹ استعمال نہ کریں۔ سیڑھیاں استعمال کریں اور دھواں ہو تو نیچے رہیں۔
3۔ سامان جمع کرنے کے لیے نہ رکیں۔
4۔ اگر محفوظ ہو تو نکلتے وقت دروازہ بند کر دیں، مگر تالا نہ لگائیں۔
5۔ باہر نکل کر عمارت سے دور جائیں اور ریسکیو 1122 کو کال کریں۔
6۔ جلتی یا دھوئیں سے بھری عمارت میں دوبارہ داخل نہ ہوں۔
7۔ اگر کپڑوں میں آگ لگ جائے تو رک جائیں، زمین پر لیٹ جائیں اور لڑھکیں۔`,
    source: "RESCUE-IQ تعلیمی مواد",
  },
];

const now = new Date();

try {
  let created = 0;
  let updated = 0;

  for (const article of articles) {
    const existing = await prisma.awarenessArticle.findFirst({
      where: {
        title: article.title,
        language: article.language,
      },
      select: { id: true },
    });

    const data = {
      ...article,
      isApproved: true,
      isPublished: true,
      approvedAt: now,
      publishedAt: now,
    };

    if (existing) {
      await prisma.awarenessArticle.update({
        where: { id: existing.id },
        data,
      });
      updated++;
    } else {
      await prisma.awarenessArticle.create({ data });
      created++;
    }
  }

  console.log(
    `Awareness seed complete. Created: ${created}, updated: ${updated}.`
  );
} catch (error) {
  console.error("Awareness seed failed:", error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
