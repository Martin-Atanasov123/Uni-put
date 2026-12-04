-- Официалният списък на ПСБО към СУ посочва 10 блока; два вече са в базата.
-- Страницата на ИУ–Варна посочва два блока на ул. „Брегалница“ 65.
-- Цени и оценки не се попълват без индивидуално потвърден източник.
with verified_blocks(university_id, block_number, city, source_url, source_publisher) as (
  values
    ('Софийски университет', 'Блок 17', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 18', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 41', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 50', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 51', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 52', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 55', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Софийски университет', 'Блок 57', 'София', 'https://uni-campus.net/общежития/', 'ПСБО – Софийски университет'),
    ('Икономически университет - Варна', 'Блок 2', 'Варна', 'https://ue-varna.bg/bg/p/7934/obuchenie/obshtezhitia', 'Икономически университет – Варна'),
    ('Медицински университет - Плевен', 'Медик 1', 'Плевен', 'https://www.mu-pleven.bg/index.php/bg/structural-units/faculty-of-medicine-2/643-general-information-fvm/8154-2026-02-10-07-18-02', 'Медицински университет – Плевен'),
    ('Медицински университет - Плевен', 'Медик 2', 'Плевен', 'https://www.mu-pleven.bg/index.php/bg/structural-units/faculty-of-medicine-2/643-general-information-fvm/8154-2026-02-10-07-18-02', 'Медицински университет – Плевен')
)
insert into public.dormitories
  (university_id, block_number, city, academic_year, source_url, source_publisher, retrieved_at, verified_at)
select v.university_id, v.block_number, v.city, '2026/2027', v.source_url,
       v.source_publisher, now(), now()
from verified_blocks v
where not exists (
  select 1 from public.dormitories d
  where d.university_id = v.university_id and d.block_number = v.block_number
);

update public.dormitories
set source_url = 'https://uni-campus.net/общежития/',
    source_publisher = 'ПСБО – Софийски университет',
    retrieved_at = now(), verified_at = now()
where university_id = 'Софийски университет'
  and block_number in ('Блок 8', 'Блок 42');

update public.dormitories
set source_url = 'https://ue-varna.bg/bg/p/7934/obuchenie/obshtezhitia',
    source_publisher = 'Икономически университет – Варна',
    retrieved_at = now(), verified_at = now()
where university_id = 'Икономически университет - Варна'
  and block_number = 'Блок 1';
