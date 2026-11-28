
-- ===== GRADES =====
insert into public.grades (id, slug, name_ar, name_en, description_ar, description_en, stage, icon, sort) values
('a0000000-0000-4000-8000-000000000001','first-intermediate','الأول المتوسط','First Intermediate','بداية المرحلة المتوسطة في برنامج المتفوقين، مع تركيز على أساسيات الرياضيات والعلوم ومهارات القراءة والكتابة.','The first year of the intermediate stage, focused on strong foundations in mathematics, science and literacy.','intermediate','book-open',1),
('a0000000-0000-4000-8000-000000000002','second-intermediate','الثاني المتوسط','Second Intermediate','تعمّق في المواد العلمية وبدء المشاركة في المسابقات العلمية المدرسية.','Deeper science study and the first school science competitions.','intermediate','calculator',2),
('a0000000-0000-4000-8000-000000000003','third-intermediate','الثالث المتوسط','Third Intermediate','سنة الامتحان الوزاري للمرحلة المتوسطة، مع حصص مراجعة أسبوعية.','The ministerial exam year for the intermediate stage, with weekly revision sessions.','intermediate','pencil',3),
('a0000000-0000-4000-8000-000000000004','fourth-preparatory','الرابع الإعدادي','Fourth Preparatory','بداية المرحلة الإعدادية بالفرع العلمي، مع مختبرات أسبوعية في الفيزياء والكيمياء والأحياء.','The start of the preparatory stage in the scientific branch, with weekly labs in physics, chemistry and biology.','preparatory','flask-conical',4),
('a0000000-0000-4000-8000-000000000005','fifth-preparatory','الخامس الإعدادي','Fifth Preparatory','مناهج متقدمة وتحضير للأولمبياد العلمي العراقي.','Advanced curriculum and preparation for the Iraqi Science Olympiad.','preparatory','atom',5),
('a0000000-0000-4000-8000-000000000006','sixth-preparatory','السادس الإعدادي','Sixth Preparatory','سنة الامتحان الوزاري للدراسة الإعدادية، مع جدول مراجعة وامتحانات تجريبية.','The final ministerial exam year, with a revision plan and mock exams.','preparatory','graduation-cap',6);

-- ===== STAFF =====
insert into public.staff (id, name_ar, name_en, title_ar, title_en, email, photo_url, bio_ar, bio_en, sort) values
('b0000000-0000-4000-8000-000000000001','د. حيدر عبد الأمير الموسوي','Dr. Haider Abdulameer Al-Mousawi','مدير المدرسة','Principal','principal@alriyada.edu.iq','/images/principal.jpg','دكتوراه في طرائق تدريس الفيزياء، يعمل في التعليم منذ عام 2004.','PhD in physics education, working in schools since 2004.',1),
('b0000000-0000-4000-8000-000000000002','أ. رنا محمود التميمي','Ms. Rana Mahmoud Al-Tamimi','معاونة المدير لشؤون الطلبة','Deputy Principal, Student Affairs','students@alriyada.edu.iq',null,'','',2),
('b0000000-0000-4000-8000-000000000003','أ. زينب فاضل حسن','Ms. Zainab Fadhil Hassan','مدرّسة الرياضيات','Mathematics Teacher','z.hassan@alriyada.edu.iq',null,'','',3),
('b0000000-0000-4000-8000-000000000004','أ. علي جاسم محمد','Mr. Ali Jassim Mohammed','مدرّس الفيزياء','Physics Teacher','a.mohammed@alriyada.edu.iq',null,'','',4),
('b0000000-0000-4000-8000-000000000005','أ. مريم عادل الربيعي','Ms. Maryam Adil Al-Rubaie','مدرّسة الكيمياء','Chemistry Teacher','m.alrubaie@alriyada.edu.iq',null,'','',5),
('b0000000-0000-4000-8000-000000000006','أ. حسين كريم العبيدي','Mr. Hussein Kareem Al-Obaidi','مدرّس الأحياء','Biology Teacher','h.alobaidi@alriyada.edu.iq',null,'','',6),
('b0000000-0000-4000-8000-000000000007','أ. نور الهدى صباح','Ms. Nour Al-Huda Sabah','مدرّسة اللغة العربية','Arabic Language Teacher','n.sabah@alriyada.edu.iq',null,'','',7),
('b0000000-0000-4000-8000-000000000008','أ. عمر خالد السامرائي','Mr. Omar Khalid Al-Samarrai','مدرّس اللغة الإنكليزية','English Language Teacher','o.alsamarrai@alriyada.edu.iq',null,'','',8);

-- ===== CLASSES =====
insert into public.classes (id, grade_id, slug, name_ar, name_en, branch, description_ar, description_en, supervisor_staff_id, owner_id, sort) values
('c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004','fourth-sci-a','الرابع العلمي / شعبة أ','Fourth Scientific – Section A','scientific','شعبة من 28 طالباً وطالبة. حصة مختبر أسبوعية يوم الثلاثاء، ونادي رياضيات بعد الدوام يوم الأحد.','A section of 28 students. Weekly lab session on Tuesday and a maths club after school on Sunday.','b0000000-0000-4000-8000-000000000003',null,1),
('c0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000004','fourth-sci-b','الرابع العلمي / شعبة ب','Fourth Scientific – Section B','scientific','شعبة من 27 طالباً وطالبة. حصة مختبر أسبوعية يوم الأربعاء.','A section of 27 students. Weekly lab session on Wednesday.','b0000000-0000-4000-8000-000000000004',null,2),
('c0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000005','fifth-sci-a','الخامس العلمي / شعبة أ','Fifth Scientific – Section A','scientific','شعبة من 25 طالباً وطالبة، يشارك عدد منهم في فريق الأولمبياد العلمي.','A section of 25 students, several of whom are on the school Science Olympiad team.','b0000000-0000-4000-8000-000000000006',null,3);

-- ===== SUBJECTS =====
insert into public.subjects (class_id, name_ar, name_en, image_url, alt_ar, alt_en, icon, teacher_staff_id, description_ar, description_en, weekly_hours, room, sort)
select c.id, s.name_ar, s.name_en, s.img, s.alt_ar, s.alt_en, s.icon, s.teacher::uuid, s.d_ar, s.d_en, s.hours, s.room, s.sort
from public.classes c
cross join lateral (values
  ('الرياضيات','Mathematics','/images/subjects/math.jpg','دفتر ومسطرة ومعادلات على السبورة','Notebook, ruler and equations on a board','calculator','b0000000-0000-4000-8000-000000000003','الجبر والهندسة التحليلية والمثلثات، مع واجب أسبوعي قصير.','Algebra, analytic geometry and trigonometry, with a short weekly assignment.',6,'A-12',1),
  ('الفيزياء','Physics','/images/subjects/physics.jpg','أدوات مختبر الفيزياء','Physics lab equipment','atom','b0000000-0000-4000-8000-000000000004','الحركة والقوى والطاقة، مع تجربة مختبرية كل أسبوعين.','Motion, forces and energy, with a lab experiment every two weeks.',4,'Lab-P',2),
  ('الكيمياء','Chemistry','/images/subjects/chemistry.jpg','دوارق كيمياء على طاولة المختبر','Chemistry flasks on a lab bench','flask-conical','b0000000-0000-4000-8000-000000000005','بنية الذرة والجدول الدوري والتفاعلات الكيميائية.','Atomic structure, the periodic table and chemical reactions.',4,'Lab-C',3),
  ('الأحياء','Biology','/images/subjects/biology.jpg','مجهر وعينات نباتية','A microscope and plant samples','microscope','b0000000-0000-4000-8000-000000000006','الخلية والوراثة وأجهزة جسم الإنسان.','The cell, genetics and human body systems.',3,'Lab-B',4),
  (case when c.slug = 'fifth-sci-a' then 'اللغة الإنكليزية' else 'اللغة العربية' end,
   case when c.slug = 'fifth-sci-a' then 'English Language' else 'Arabic Language' end,
   case when c.slug = 'fifth-sci-a' then '/images/subjects/english.jpg' else '/images/subjects/arabic.jpg' end,
   case when c.slug = 'fifth-sci-a' then 'كتب باللغة الإنكليزية' else 'كتاب عربي وقلم خط' end,
   case when c.slug = 'fifth-sci-a' then 'English books' else 'An Arabic book and a calligraphy pen' end,
   'book-open',
   case when c.slug = 'fifth-sci-a' then 'b0000000-0000-4000-8000-000000000008' else 'b0000000-0000-4000-8000-000000000007' end,
   case when c.slug = 'fifth-sci-a' then 'القراءة والكتابة والمحادثة، مع مشروع قراءة لكل فصل.' else 'النحو والبلاغة والأدب، مع نص للحفظ كل أسبوعين.' end,
   case when c.slug = 'fifth-sci-a' then 'Reading, writing and speaking, with one reading project per term.' else 'Grammar, rhetoric and literature, with a passage to memorise every two weeks.' end,
   case when c.slug = 'fifth-sci-a' then 4 else 5 end, 'A-14', 5)
) as s(name_ar, name_en, img, alt_ar, alt_en, icon, teacher, d_ar, d_en, hours, room, sort);

-- ===== PERIODS =====
insert into public.periods (name_ar, name_en, start_time, end_time, sort) values
('الحصة الأولى','Period 1','08:00','08:45',1),
('الحصة الثانية','Period 2','08:50','09:35',2),
('الحصة الثالثة','Period 3','09:40','10:25',3),
('الحصة الرابعة','Period 4','10:45','11:30',4),
('الحصة الخامسة','Period 5','11:35','12:20',5),
('الحصة السادسة','Period 6','12:25','13:10',6);

-- ===== TIMETABLE =====
insert into public.timetable_entries (class_id, day, period_id, subject_id)
select c.id, d.day, p.id,
  (array_agg(su.id order by su.sort))[((d.day * 6 + p.sort + c.sort) % 5) + 1]
from public.classes c
cross join generate_series(0, 4) as d(day)
cross join public.periods p
join public.subjects su on su.class_id = c.id
group by c.id, c.sort, d.day, p.id, p.sort;

-- ===== PAGES =====
insert into public.pages (slug, title_ar, title_en, body_ar, body_en, updated_by_name) values
('about','عن المدرسة','About the school',
'## من نحن
ثانوية الريادة للمتفوقين مدرسة حكومية تتبع وزارة التربية العراقية، تستقبل الطلبة المتفوقين من الأول المتوسط حتى السادس الإعدادي.

## رؤيتنا
أن يتخرج طلبتنا قادرين على التفكير العلمي، والعمل ضمن فريق، وخدمة مجتمعهم.

## رسالتنا
- تقديم مناهج وزارة التربية بعمق أكبر ومختبرات أسبوعية
- رعاية المواهب العلمية والأدبية عبر النوادي والمسابقات
- بيئة مدرسية آمنة ومنضبطة تحترم الطالب وأسرته

## القبول والاختيار
- يكون القبول في الأول المتوسط والرابع الإعدادي فقط
- معدل لا يقل عن 95% في الامتحان الوزاري للمرحلة السابقة
- اجتياز اختبار القبول في الرياضيات والعلوم واللغة العربية
- مقابلة قصيرة مع الطالب وولي أمره
- تُعلن مواعيد التقديم في صفحة الأخبار في شهر تموز من كل عام',
'## Who we are
Al-Riyada Secondary School for the Gifted is a government school under the Iraqi Ministry of Education. We teach high-achieving students from First Intermediate to Sixth Preparatory.

## Our vision
Graduates who think scientifically, work well in teams and serve their community.

## Our mission
- Teach the Ministry curriculum in more depth, with weekly lab sessions
- Support scientific and literary talent through clubs and competitions
- Keep a safe, orderly school that respects students and their families

## Admission and selection
- Admission is open for First Intermediate and Fourth Preparatory only
- A score of at least 95% in the previous stage''s ministerial exam
- Passing the entrance test in mathematics, science and Arabic
- A short interview with the student and a parent or guardian
- Application dates are announced on the News page every July', 'إدارة المدرسة'),
('rules','قواعد السلوك المدرسي','School Rules and Code of Conduct',
'## الدوام
- يبدأ الدوام الساعة 7:45 صباحاً من الأحد إلى الخميس
- التأخر أكثر من ثلاث مرات في الشهر يستدعي حضور ولي الأمر
- الغياب يُبرَّر بتقرير طبي أو ورقة من ولي الأمر خلال يومين

## الزي المدرسي
- القميص الأبيض والبنطلون أو التنورة باللون الكحلي
- الحذاء أسود أو كحلي، ولا يُسمح بالملابس الرياضية إلا في حصة الرياضة

## داخل الصف
- احترام المدرّس والزملاء والاستماع أثناء الشرح
- الهاتف المحمول يُسلَّم صباحاً ويُستلم نهاية الدوام
- إحضار الكتب والدفاتر وأدوات المختبر المطلوبة

## السلوك
- يُمنع التنمر بكل أشكاله، داخل المدرسة وعلى الإنترنت
- يُمنع التدخين وإدخال أي أداة خطرة
- الحفاظ على نظافة الصفوف والمختبرات والمكتبة

## العقوبات
تتدرج العقوبات من التنبيه الشفهي إلى استدعاء ولي الأمر ثم الإحالة إلى مجلس المدرسة، وفق تعليمات وزارة التربية.',
'## Attendance
- School starts at 7:45 am, Sunday to Thursday
- More than three late arrivals in a month means a parent is asked to come in
- Absences need a medical note or a note from a parent within two days

## Uniform
- White shirt with navy trousers or skirt
- Black or navy shoes. Sports clothes only for PE lessons

## In class
- Respect teachers and classmates and listen during lessons
- Mobile phones are handed in each morning and collected at the end of the day
- Bring the books, notebooks and lab equipment you need

## Behaviour
- Bullying of any kind is not allowed, at school or online
- No smoking and no dangerous items
- Keep classrooms, labs and the library clean

## Consequences
Consequences move from a verbal warning, to a meeting with a parent, to referral to the school council, following Ministry of Education instructions.', 'إدارة المدرسة'),
('safety','إجراءات السلامة','Safety Measures',
'## الإخلاء والطوارئ
- تدريب على الإخلاء مرة كل فصل دراسي
- نقطة التجمع: الساحة الأمامية قرب البوابة الرئيسية
- خرائط الإخلاء معلقة في كل ممر

## المختبرات
- ارتداء النظارات الواقية والصدرية في كل تجربة
- لا يدخل الطالب المختبر دون وجود المدرّس
- تُحفظ المواد الكيميائية في خزانة مقفلة

## الصحة
- غرفة إسعافات أولية في الطابق الأرضي، والمرشدة الصحية موجودة طوال الدوام
- يُبلغ ولي الأمر فوراً في حال إصابة الطالب أو مرضه

## الدخول والخروج
- البوابة تُغلق الساعة 8:00 ولا يدخل الزوار إلا عبر الإدارة
- لا يغادر الطالب قبل نهاية الدوام إلا مع ولي أمره',
'## Evacuation and emergencies
- An evacuation drill once every term
- Assembly point: the front yard near the main gate
- Evacuation maps are posted in every corridor

## Labs
- Safety glasses and lab coats for every experiment
- Students never enter a lab without a teacher
- Chemicals are kept in a locked cabinet

## Health
- A first-aid room on the ground floor, with the school health officer on site all day
- Parents are told straight away if a student is hurt or unwell

## Arriving and leaving
- The gate closes at 8:00 am and visitors enter only through the office
- Students leave early only with a parent or guardian', 'أ. رنا محمود التميمي'),
('privacy','سياسة الخصوصية','Privacy Policy',
'## ما الذي نجمعه
نجمع أقل قدر من البيانات: الاسم الأول واسم العائلة والبريد الإلكتروني والمرحلة الدراسية. لا نطلب عنوان السكن ولا رقم الهاتف.

## كيف نستخدمها
- لتسجيل الدخول وإظهار الصفوف والمواد الخاصة بالطالب
- في المنتديات يظهر الاسم الأول والمرحلة فقط

## الصور والأسماء
لا تُنشر صورة أي طالب أو اسمه في لوحة الشرف أو المعرض إلا بموافقة ولي الأمر، ويمكن سحب الموافقة في أي وقت.

## النتائج
نتائج الطالب خاصة، يراها الطالب وولي أمره ومدرّسوه فقط.

## حذف البيانات
يمكن لولي الأمر طلب حذف حساب الطالب وبياناته بمراسلة إدارة المدرسة.

## ملاحظة
نلتزم بتعليمات وزارة التربية العراقية بشأن بيانات الطلبة. هذه السياسة قيد المراجعة من إدارة المدرسة.',
'## What we collect
We collect as little as possible: first name, family name, email and grade. We do not ask for home address or phone number.

## How we use it
- To sign in and show each student their own classes and subjects
- In forums, only a first name and grade are shown

## Photos and names
No student photo or name is published on the Honor Board or in the gallery without a parent''s consent, and consent can be withdrawn at any time.

## Results
Results are private. Only the student, their parent and their teachers can see them.

## Deleting data
A parent can ask the school office to delete a student''s account and data.

## Note
We follow Iraqi Ministry of Education instructions on student data. This policy is under review by the school administration.', 'إدارة المدرسة'),
('activities','النوادي والمختبرات والمكتبة','Clubs, Labs and Library',
'## المختبرات
- مختبر الفيزياء، مختبر الكيمياء، مختبر الأحياء
- مختبر الحاسوب مع 30 جهازاً
- مختبر مفتوح للمشاريع العلمية يوم الخميس بعد الدوام

## المكتبة
أكثر من 4,000 كتاب بالعربية والإنكليزية. الإعارة لمدة أسبوعين، والمكتبة مفتوحة من 8:00 حتى 1:30.

## النوادي
- نادي الرياضيات: الأحد بعد الدوام
- نادي الروبوت والبرمجة: الثلاثاء
- نادي المناظرة والخطابة: الأربعاء
- فريق الأولمبياد العلمي: تدريب أسبوعي للطلبة المرشحين

## النشاطات
معرض العلوم السنوي، يوم القراءة، ومسابقة الخط العربي.',
'## Labs
- Physics lab, chemistry lab, biology lab
- Computer lab with 30 computers
- Open project lab on Thursdays after school

## Library
More than 4,000 books in Arabic and English. Loans last two weeks. Open from 8:00 am to 1:30 pm.

## Clubs
- Maths Club: Sundays after school
- Robotics and Coding Club: Tuesdays
- Debate and Public Speaking Club: Wednesdays
- Science Olympiad Team: weekly training for selected students

## Activities
The annual science fair, Reading Day, and the Arabic calligraphy competition.', 'إدارة المدرسة');

-- ===== POSTS =====
insert into public.posts (kind, title_ar, title_en, body_ar, body_en, pinned, published_at, author_id) values
('announcement','جدول امتحانات نصف السنة','Mid-year exam timetable','نُشر جدول امتحانات نصف السنة لجميع المراحل في صفحة جدول الامتحانات. تبدأ الامتحانات يوم الأحد 10 كانون الثاني 2027.','The mid-year exam timetable for all grades is now on the Exam Timetable page. Exams start on Sunday 10 January 2027.',true,'2026-11-08 09:00+03',null),
('news','فريقنا يحصد المركز الثاني في أولمبياد الكيمياء','Our team takes second place in the Chemistry Olympiad','حصل فريق المدرسة على المركز الثاني على مستوى المحافظة في أولمبياد الكيمياء. نشكر الطلبة وأ. مريم الربيعي على أسابيع التدريب.','The school team came second in the province in the Chemistry Olympiad. Thank you to the students and Ms. Maryam Al-Rubaie for weeks of training.',false,'2026-11-03 12:00+03',null),
('announcement','اجتماع أولياء الأمور للرابع الإعدادي','Parents'' meeting for Fourth Preparatory','يُعقد اجتماع أولياء أمور طلبة الرابع الإعدادي يوم الخميس 19 تشرين الثاني الساعة 12:30 ظهراً في القاعة الكبرى.','The parents'' meeting for Fourth Preparatory is on Thursday 19 November at 12:30 pm in the main hall.',false,'2026-11-01 10:00+03',null),
('news','افتتاح مختبر الحاسوب الجديد','New computer lab opens','افتُتح مختبر الحاسوب الجديد في الطابق الثاني، ويضم 30 جهازاً. يبدأ نادي الروبوت والبرمجة لقاءاته فيه يوم الثلاثاء.','The new computer lab on the second floor is open, with 30 computers. The Robotics and Coding Club starts meeting there on Tuesday.',false,'2026-10-25 11:00+03',null);

-- ===== EVENTS =====
insert into public.events (title_ar, title_en, description_ar, description_en, location_ar, location_en, starts_on, ends_on) values
('اجتماع أولياء أمور الرابع الإعدادي','Fourth Preparatory parents'' meeting','مناقشة نتائج الشهر الأول وخطة الفصل.','Discussing first-month results and the term plan.','القاعة الكبرى','Main hall','2026-11-19',null),
('معرض العلوم السنوي','Annual Science Fair','مشاريع طلبة المتوسطة والإعدادية، مفتوح لأولياء الأمور.','Projects from intermediate and preparatory students, open to parents.','الساحة الداخلية','Inner courtyard','2026-12-03','2026-12-04'),
('يوم القراءة','Reading Day','حصة قراءة حرة لكل الصفوف ومسابقة تلخيص.','A free-reading lesson for all classes and a summary competition.','المكتبة','Library','2026-12-10',null),
('تدريب الإخلاء','Evacuation drill','تدريب إخلاء للفصل الأول.','First-term evacuation drill.','كل المبنى','Whole building','2026-12-17',null),
('بداية امتحانات نصف السنة','Mid-year exams begin','راجع جدول الامتحانات.','See the exam timetable.','الصفوف','Classrooms','2027-01-10','2027-01-21');

-- ===== EXAMS =====
insert into public.exams (grade_id, subject_ar, subject_en, exam_date, start_time, end_time, notes_ar, notes_en) values
('a0000000-0000-4000-8000-000000000004','الرياضيات','Mathematics','2027-01-10','08:30','10:30','تُسمح الآلة الحاسبة العلمية.','Scientific calculators allowed.'),
('a0000000-0000-4000-8000-000000000004','الفيزياء','Physics','2027-01-12','08:30','10:30','',''),
('a0000000-0000-4000-8000-000000000004','الكيمياء','Chemistry','2027-01-14','08:30','10:30','',''),
('a0000000-0000-4000-8000-000000000004','الأحياء','Biology','2027-01-17','08:30','10:00','',''),
('a0000000-0000-4000-8000-000000000004','اللغة العربية','Arabic Language','2027-01-19','08:30','10:30','',''),
('a0000000-0000-4000-8000-000000000005','الرياضيات','Mathematics','2027-01-11','08:30','10:30','تُسمح الآلة الحاسبة العلمية.','Scientific calculators allowed.'),
('a0000000-0000-4000-8000-000000000005','الفيزياء','Physics','2027-01-13','08:30','10:30','',''),
('a0000000-0000-4000-8000-000000000005','الكيمياء','Chemistry','2027-01-18','08:30','10:30','',''),
('a0000000-0000-4000-8000-000000000005','اللغة الإنكليزية','English Language','2027-01-20','08:30','10:00','','');

-- ===== HONOR BOARD =====
insert into public.honor_board (first_name_ar, first_name_en, grade_label_ar, grade_label_en, achievement_ar, achievement_en, photo_url, alt_ar, alt_en, consent, sort) values
('سارة','Sara','الخامس الإعدادي','Fifth Preparatory','المركز الثاني في أولمبياد الكيمياء على مستوى المحافظة','Second place, provincial Chemistry Olympiad','/images/students/student-1.png','صورة الطالبة سارة','Photo of Sara',true,1),
('يوسف','Yousif','الرابع الإعدادي','Fourth Preparatory','أعلى درجة في اختبار الرياضيات الشهري','Top score in the monthly maths test','/images/students/student-2.png','صورة الطالب يوسف','Photo of Yousif',true,2),
('مصطفى','Mustafa','الثالث المتوسط','Third Intermediate','الفائز بمسابقة الخط العربي المدرسية','Winner of the school Arabic calligraphy competition','/images/students/student-3.png','صورة الطالب مصطفى','Photo of Mustafa',true,3);

-- ===== GALLERY =====
insert into public.gallery (album_ar, album_en, image_url, alt_ar, alt_en, sort) values
('المختبرات','Labs','/images/gallery/lab.jpg','طلبة في مختبر الكيمياء','Students in the chemistry lab',1),
('المكتبة','Library','/images/gallery/library.jpg','رفوف المكتبة المدرسية','School library shelves',2),
('الساحة','Courtyard','/images/gallery/courtyard.jpg','الساحة المدرسية صباحاً','The school courtyard in the morning',3),
('المختبرات','Labs','/images/subjects/physics.jpg','أدوات مختبر الفيزياء','Physics lab equipment',4),
('المكتبة','Library','/images/subjects/arabic.jpg','كتاب عربي وقلم خط','An Arabic book and a calligraphy pen',5),
('المختبرات','Labs','/images/subjects/biology.jpg','مجهر في مختبر الأحياء','A microscope in the biology lab',6);

-- ===== FORUMS =====
insert into public.forum_categories (slug, name_ar, name_en, description_ar, description_en, grade_id, sort)
values
('general','عام','General','أسئلة ونقاشات عامة حول المدرسة.','General questions and school discussion.',null,1),
('homework-help','مساعدة في الواجبات','Homework Help','اسأل عن مسألة أو فكرة لم تتضح لك.','Ask about a problem or idea you are stuck on.',null,2),
('clubs','النوادي','Clubs','مواعيد النوادي ومشاريعها.','Club times and projects.',null,3),
('events','الفعاليات','Events','المعارض والمسابقات والرحلات داخل المدرسة.','Fairs, competitions and on-campus events.',null,4);
insert into public.forum_categories (slug, name_ar, name_en, description_ar, description_en, grade_id, sort)
select 'grade-' || g.slug, 'منتدى ' || g.name_ar, g.name_en || ' forum', 'نقاشات طلبة ' || g.name_ar || '.', 'Discussion for ' || g.name_en || ' students.', g.id, 10 + g.sort
from public.grades g;

insert into public.forum_threads (id, category_id, title, author_first_name, author_kind, author_grade_id, pinned, post_count, created_at, last_post_at)
select 'd0000000-0000-4000-8000-000000000001', id, 'قواعد المنتدى — اقرأها قبل النشر', 'رنا', 'teacher', null, true, 1, '2026-10-20 09:00+03', '2026-10-20 09:00+03' from public.forum_categories where slug = 'general';
insert into public.forum_threads (id, category_id, title, author_first_name, author_kind, author_grade_id, post_count, created_at, last_post_at)
select 'd0000000-0000-4000-8000-000000000002', id, 'كيف أحل معادلات الدرجة الثانية بالقانون العام؟', 'يوسف', 'student', 'a0000000-0000-4000-8000-000000000004', 2, '2026-11-05 17:00+03', '2026-11-05 19:30+03' from public.forum_categories where slug = 'homework-help';
insert into public.forum_threads (id, category_id, title, author_first_name, author_kind, author_grade_id, post_count, created_at, last_post_at)
select 'd0000000-0000-4000-8000-000000000003', id, 'Robotics club: what should we build this term?', 'Omar', 'teacher', null, 1, '2026-11-02 13:00+03', '2026-11-02 13:00+03' from public.forum_categories where slug = 'clubs';

insert into public.forum_posts (thread_id, body, author_first_name, author_kind, author_grade_id, created_at) values
('d0000000-0000-4000-8000-000000000001','أهلاً بكم في منتدى المدرسة. يظهر اسمك الأول ومرحلتك فقط. لا تنشر رقم هاتف أو بريداً إلكترونياً أو روابط. احترم زملاءك، واستخدم زر الإبلاغ إذا رأيت شيئاً غير مناسب.','رنا','teacher',null,'2026-10-20 09:00+03'),
('d0000000-0000-4000-8000-000000000002','في واجب الرياضيات السؤال الرابع، لم أفهم متى يكون المميز سالباً. هل يعني أن المعادلة ليس لها حل؟','يوسف','student','a0000000-0000-4000-8000-000000000004','2026-11-05 17:00+03'),
('d0000000-0000-4000-8000-000000000002','نعم، إذا كان المميز (ب² − 4أج) أقل من صفر فليس للمعادلة جذور حقيقية. جرّب السؤال مرة أخرى وسنراجعه في حصة الأحد.','زينب','teacher',null,'2026-11-05 19:30+03'),
('d0000000-0000-4000-8000-000000000003','We have parts for two line-following robots and one robotic arm. Post your ideas here before Tuesday''s meeting.','Omar','teacher',null,'2026-11-02 13:00+03');

-- ===== BLOCKED WORDS =====
insert into public.blocked_words (word, match_mode) values
('fuck','contains'),('shit','contains'),('cunt','contains'),('bitch','contains'),('asshole','contains'),('motherf','contains'),('wanker','contains'),('whore','contains'),('slut','contains'),('nigg','contains'),('faggot','contains'),('dickhead','contains'),
('dick','word'),('pussy','word'),('bastard','word'),('fag','word'),('cock','word'),('porn','word'),('retard','word'),('stfu','word'),('wtf','word'),
('كس','word'),('زب','word'),('عير','word'),('طيز','word'),('نيك','word'),('خرا','word'),('خره','word'),('كواد','word'),('زمال','word'),('مطي','word'),('سرسري','word'),('عرص','word'),('ديوث','word'),('حقير','word'),('قذر','word'),
('كسمك','contains'),('كس امك','contains'),('كس اختك','contains'),('انيجك','contains'),('نيجك','contains'),('منيوج','contains'),('منيوك','contains'),('قحبه','contains'),('كحبه','contains'),('شرموط','contains'),('ابن الكلب','contains'),('ابن القحبه','contains'),('عيري','contains'),('زبي','contains'),('تفو عليك','contains'),('انقلع','contains');

-- ===== SITE SETTINGS =====
insert into public.site_settings (key, value) values
('general', '{
  "name_ar":"ثانوية الريادة للمتفوقين","name_en":"Al-Riyada Secondary School for the Gifted",
  "short_ar":"الريادة","short_en":"Al-Riyada",
  "logo_url":"","digits":"western","show_hijri":true,"results_enabled":false,
  "email":"info@alriyada.edu.iq","phone":"","address_ar":"العراق — يُضاف العنوان من لوحة الإدارة","address_en":"Iraq — address can be added from the admin panel",
  "hours_ar":"الأحد – الخميس، 7:45 صباحاً – 1:30 ظهراً","hours_en":"Sunday – Thursday, 7:45 am – 1:30 pm"
}'::jsonb),
('social', '{"telegram":"","instagram":"","facebook":"","whatsapp":"","youtube":""}'::jsonb),
('theme', '{"navy":"#0B1F4B","deep":"#071433","gold":"#D4A017","light_gold":"#F5D76E","white":"#FFFFFF","off_white":"#F6F8FC","gray":"#475569"}'::jsonb),
('nav', '[
  {"label_ar":"عن المدرسة","label_en":"About","to":"/about"},
  {"label_ar":"المراحل الدراسية","label_en":"Grades","to":"/grades"},
  {"label_ar":"الأخبار","label_en":"News","to":"/news"},
  {"label_ar":"الفعاليات","label_en":"Events","to":"/events"},
  {"label_ar":"لوحة الشرف","label_en":"Honor Board","to":"/honor"},
  {"label_ar":"المنتديات","label_en":"Forums","to":"/forums"},
  {"label_ar":"اتصل بنا","label_en":"Contact","to":"/contact"}
]'::jsonb),
('home', '{
  "hero": {
    "title_ar":"تعليم جادّ لطلبة متفوقين","title_en":"Serious learning for gifted students",
    "tagline_ar":"مدرسة حكومية تتبع وزارة التربية العراقية، من الأول المتوسط إلى السادس الإعدادي","tagline_en":"A government school under the Iraqi Ministry of Education, from First Intermediate to Sixth Preparatory",
    "body_ar":"نعلّم المناهج الوزارية بعمق أكبر، مع مختبرات أسبوعية ونوادٍ علمية وتحضير للأولمبياد، في بيئة منضبطة وآمنة.","body_en":"We teach the Ministry curriculum in more depth, with weekly labs, science clubs and Olympiad preparation, in a calm and safe school.",
    "cta_ar":"ابدأ الآن","cta_en":"Get Started","cta_to":"/grades",
    "image1":"/images/students/student-1.png","image1_alt_ar":"طالبة تحمل كتباً","image1_alt_en":"A student holding books",
    "image2":"/images/students/student-2.png","image2_alt_ar":"طالب يحمل دفتراً","image2_alt_en":"A student holding a notebook",
    "image3":"/images/students/student-3.png","image3_alt_ar":"طالب يحمل مجسم الكرة الأرضية","image3_alt_en":"A student holding a globe"
  },
  "stats": [
    {"value":"620","label_ar":"طالب وطالبة في ست مراحل","label_en":"students across six grades"},
    {"value":"48","label_ar":"مدرّساً ومدرّسة","label_en":"teachers"},
    {"value":"6","label_ar":"مختبرات علمية وحاسوب","label_en":"science and computer labs"}
  ],
  "principal": {
    "name_ar":"د. حيدر عبد الأمير الموسوي","name_en":"Dr. Haider Abdulameer Al-Mousawi",
    "role_ar":"مدير المدرسة","role_en":"Principal","photo":"/images/principal.jpg",
    "message_ar":"أهلاً بكم في ثانوية الريادة. طلبتنا جاؤوا إلينا بعد سنوات من الجهد، ومهمتنا أن نحافظ على هذا الجهد وننميه: دروس واضحة، ومختبرات حقيقية، ومدرّسون يعرفون كل طالب باسمه. أبواب الإدارة مفتوحة لأولياء الأمور من الأحد إلى الخميس.",
    "message_en":"Welcome to Al-Riyada. Our students come to us after years of hard work, and our job is to protect and grow that effort: clear lessons, real lab work, and teachers who know every student by name. The office is open to parents from Sunday to Thursday."
  },
  "sections": [
    {"id":"hero","visible":true,"title_ar":"","title_en":""},
    {"id":"grades","visible":true,"title_ar":"المراحل الدراسية","title_en":"Grades"},
    {"id":"principal","visible":true,"title_ar":"كلمة المدير","title_en":"A word from the principal"},
    {"id":"resources","visible":true,"title_ar":"مصادر الصفوف","title_en":"Class Resources"},
    {"id":"honor","visible":true,"title_ar":"لوحة الشرف","title_en":"Honor Board"},
    {"id":"news","visible":true,"title_ar":"آخر الأخبار","title_en":"Latest news"},
    {"id":"signup","visible":true,"title_ar":"انضم إلى بوابة المدرسة","title_en":"Join the school portal"}
  ]
}'::jsonb),
('texts', '{}'::jsonb);

-- ===== AUDIT TRIGGERS (after seeding) =====
do $$
declare t text;
begin
  foreach t in array array['grades','staff','classes','subjects','periods','timetable_entries','pages','posts','homework','resources','events','exams','honor_board','gallery','site_settings','forum_categories','blocked_words','user_roles','grade_teachers','parent_links','invite_codes','results']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.audit_row()', t);
  end loop;
  foreach t in array array['forum_threads','forum_posts']
  loop
    execute format('create trigger audit_%1$s after update or delete on public.%1$I for each row execute function public.audit_row()', t);
  end loop;
end $$;
create trigger audit_profiles after update or delete on public.profiles
  for each row when (auth.uid() is distinct from old.id) execute function public.audit_row();
