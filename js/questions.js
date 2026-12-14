// Questions for studying a pericope, by stage and genre.
// Built on: Fee & Stuart (genres), Gordon Fee (NT exegesis), Haddon Robinson (Big Idea: subject + complement),
// Bryan Chapell (Fallen Condition Focus), Sidney Greidanus (preaching Christ from the whole Bible).

export const GENRES = ['narrative', 'law', 'poetry', 'wisdom', 'prophecy', 'gospel', 'epistle', 'apocalyptic'];

const BOOK_GENRE = [
  'narrative', 'narrative', 'law', 'narrative', 'law', 'narrative', 'narrative', 'narrative', 'narrative', 'narrative',
  'narrative', 'narrative', 'narrative', 'narrative', 'narrative', 'narrative', 'narrative', 'wisdom', 'poetry', 'wisdom',
  'wisdom', 'poetry', 'prophecy', 'prophecy', 'poetry', 'prophecy', 'prophecy', 'prophecy', 'prophecy', 'prophecy',
  'prophecy', 'narrative', 'prophecy', 'prophecy', 'prophecy', 'prophecy', 'prophecy', 'prophecy', 'prophecy',
  'gospel', 'gospel', 'gospel', 'gospel', 'narrative',
  'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle',
  'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'epistle', 'apocalyptic'
];
export function guessGenre(book, chapter) {
  if (book === 26 && chapter >= 7) return 'apocalyptic';   // Daniel 7–12
  if (book === 37 && chapter <= 6) return 'apocalyptic';  // Zechariah 1–6 visions
  return BOOK_GENRE[book] || 'narrative';
}

export const STAGES = {
  ru: { obs: 'Наблюдение', int: 'Толкование', idea: 'Главная мысль', hom: 'Гомилетика' },
  az: { obs: 'Müşahidə', int: 'Təfsir', idea: 'Əsas fikir', hom: 'Homiletika' }
};
export const GENRE_NAMES = {
  ru: { narrative: 'Повествование', law: 'Закон', poetry: 'Поэзия', wisdom: 'Мудрость', prophecy: 'Пророчество', gospel: 'Евангелие', epistle: 'Послание', apocalyptic: 'Апокалиптика' },
  az: { narrative: 'Hekayə', law: 'Qanun', poetry: 'Poeziya', wisdom: 'Hikmət', prophecy: 'Peyğəmbərlik', gospel: 'Müjdə', epistle: 'Məktub', apocalyptic: 'Apokaliptika' }
};

const Q = {
  ru: {
    o1: 'Границы. Почему отрывок начинается и заканчивается именно здесь? Что меняется на границах: место, время, тема, говорящий?',
    o2: 'Контекст. Что стоит непосредственно до и после? Какую роль отрывок играет в книге?',
    o3: 'Структура. Разделите отрывок на части и дайте каждой короткий заголовок.',
    o4: 'Повторы и ключевые слова. Какие слова, образы, идеи повторяются?',
    o5: 'Связки и логика. Где «поэтому», «но», «чтобы», «потому что»? Что они связывают?',
    o6: 'Вопросы к тексту. Что удивляет, что непонятно, что сказано не так, как вы ожидали?',
    g_narrative: 'Сюжет. Кто действующие лица? Где завязка, конфликт, кульминация, развязка? Что делает и говорит Бог?',
    g_law: 'Закон. Какую ситуацию он регулирует? Это повеление, запрет, наказание или обрядовое предписание? Что он показывает о святости Бога?',
    g_poetry: 'Поэзия. Какие параллелизмы и образы? Как движется чувство (жалоба → доверие → хвала)? К кому обращается автор?',
    g_wisdom: 'Мудрость. Какое наблюдение о жизни здесь? Какой контраст (мудрый и глупый, праведный и нечестивый)? Это общее правило или обетование?',
    g_prophecy: 'Пророчество. К кому и когда обращено? Это обвинение, приговор, призыв к покаянию или обетование? Исполнилось ли оно и как?',
    g_gospel: 'Евангелие. Что эпизод открывает о личности и миссии Иисуса? Как реагируют люди? Если есть параллели в других Евангелиях — чем отличается этот рассказ?',
    g_epistle: 'Аргумент. Проследите мысль: тезис, доводы, вывод. Где индикатив (что сделал Бог) и где императив (что делать нам)?',
    g_apocalyptic: 'Символы. Какие образы и числа здесь? Как их объясняет сам текст или Ветхий Завет? Какое главное послание для страдающих читателей?',
    i1: 'Исторический и культурный фон. Что нужно знать о мире первых читателей, чтобы понять текст?',
    i2: 'Трудные слова. Какие ключевые термины стоит проверить в комментариях, словаре, других переводах?',
    i3: 'Первые слушатели. Что этот текст означал для них?',
    i4: 'Параллели. Где ещё в Писании звучит эта тема?',
    i5: 'История спасения. Как отрывок ведёт ко Христу: обетование, прообраз, контраст, исполнение?',
    i6: 'Комментарии. Что говорит Study Bible и другие толкователи? Где ваше понимание расходится с ними?',
    m1: 'Тема. О чём говорит автор? Одной короткой фразой.',
    m2: 'Дополнение. Что именно автор говорит об этой теме?',
    m3: 'Экзегетическая идея. Тема и дополнение одним предложением — что текст значил тогда.',
    m4: 'Цель автора. Чего он хотел добиться от читателей?',
    h1: 'Нужда слушателей. Какую слабость, грех или нужду, общую с первыми читателями, затрагивает текст?',
    h2: 'Идея проповеди. Главная мысль одним запоминающимся предложением для сегодняшних слушателей.',
    h3: 'Цель проповеди. Что слушатели должны понять, почувствовать и сделать?',
    h4: 'План. 2–4 пункта, которые вытекают из структуры текста.',
    h5: 'Применение. Конкретно: кому, в какой ситуации, что изменить?',
    h6: 'Иллюстрации. Что поможет слушателям увидеть мысль?',
    h7: 'Благодать. Как Евангелие даёт силу исполнить применение, а не только требует его?'
  },
  az: {
    o1: 'Sərhədlər. Parça niyə məhz burada başlayır və bitir? Sərhədlərdə nə dəyişir: yer, zaman, mövzu, danışan?',
    o2: 'Kontekst. Bilavasitə əvvəl və sonra nə gəlir? Parça kitabda hansı rolu oynayır?',
    o3: 'Quruluş. Parçanı hissələrə bölün və hər birinə qısa başlıq verin.',
    o4: 'Təkrarlar və açar sözlər. Hansı sözlər, obrazlar, fikirlər təkrarlanır?',
    o5: 'Bağlayıcılar və məntiq. Harada «buna görə», «amma», «ki», «çünki» var? Onlar nəyi bağlayır?',
    o6: 'Mətnə suallar. Nə təəccübləndirir, nə aydın deyil, nə gözlədiyinizdən fərqli deyilib?',
    g_narrative: 'Süjet. İştirakçılar kimlərdir? Başlanğıc, münaqişə, kulminasiya, nəticə haradadır? Allah nə edir və nə deyir?',
    g_law: 'Qanun. Hansı vəziyyəti tənzimləyir? Bu əmr, qadağa, cəza, yoxsa ayin göstərişidir? Allahın müqəddəsliyi haqqında nə göstərir?',
    g_poetry: 'Poeziya. Hansı paralelizmlər və obrazlar var? Hiss necə dəyişir (şikayət → güvən → həmd)? Müəllif kimə müraciət edir?',
    g_wisdom: 'Hikmət. Burada həyat haqqında hansı müşahidə var? Hansı ziddiyyət (müdrik və axmaq, saleh və pis)? Bu ümumi qayda, yoxsa vəddir?',
    g_prophecy: 'Peyğəmbərlik. Kimə və nə vaxt deyilib? Bu ittiham, hökm, tövbəyə çağırış, yoxsa vəddir? Yerinə yetibmi və necə?',
    g_gospel: 'Müjdə. Bu hadisə İsanın şəxsiyyəti və missiyası haqqında nə açır? İnsanlar necə reaksiya verir? Digər Müjdələrdə paralel varsa — bu hekayə nə ilə fərqlənir?',
    g_epistle: 'Arqument. Fikri izləyin: tezis, dəlillər, nəticə. Harada indikativ (Allah nə edib), harada imperativ (biz nə etməliyik)?',
    g_apocalyptic: 'Simvollar. Burada hansı obrazlar və rəqəmlər var? Onları mətnin özü və ya Əhdi-Ətiq necə izah edir? Əziyyət çəkən oxucular üçün əsas mesaj nədir?',
    i1: 'Tarixi və mədəni fon. Mətni anlamaq üçün ilk oxucuların dünyası haqqında nə bilmək lazımdır?',
    i2: 'Çətin sözlər. Hansı açar terminləri şərhlərdə, lüğətdə, başqa tərcümələrdə yoxlamaq lazımdır?',
    i3: 'İlk dinləyicilər. Bu mətn onlar üçün nə demək idi?',
    i4: 'Paralellər. Müqəddəs Yazıların başqa harasında bu mövzu səslənir?',
    i5: 'Xilas tarixi. Parça Məsihə necə aparır: vəd, prototip, ziddiyyət, yerinə yetmə?',
    i6: 'Şərhlər. Study Bible və başqa təfsirçilər nə deyir? Sizin anlayışınız harada onlardan fərqlənir?',
    m1: 'Mövzu. Müəllif nədən danışır? Bir qısa ifadə ilə.',
    m2: 'Tamamlama. Müəllif bu mövzu haqqında konkret nə deyir?',
    m3: 'Ekzegetik ideya. Mövzu və tamamlama bir cümlədə — mətn o zaman nə demək idi.',
    m4: 'Müəllifin məqsədi. O, oxuculardan nəyə nail olmaq istəyirdi?',
    h1: 'Dinləyicilərin ehtiyacı. Mətn ilk oxucularla ortaq olan hansı zəifliyə, günaha və ya ehtiyaca toxunur?',
    h2: 'Vəzin ideyası. Bugünkü dinləyicilər üçün əsas fikir bir yadda qalan cümlədə.',
    h3: 'Vəzin məqsədi. Dinləyicilər nəyi anlamalı, hiss etməli və etməlidir?',
    h4: 'Plan. Mətnin quruluşundan çıxan 2–4 bənd.',
    h5: 'Tətbiq. Konkret: kimə, hansı vəziyyətdə, nəyi dəyişmək?',
    h6: 'İllüstrasiyalar. Dinləyicilərə fikri görməyə nə kömək edər?',
    h7: 'Lütf. Müjdə tətbiqi yerinə yetirmək üçün necə güc verir, sadəcə tələb etmir?'
  }
};

export function questionsFor(genre, lang) {
  const q = Q[lang] || Q.ru;
  return [
    { stage: 'obs', items: ['o1', 'o2', 'o3', 'g_' + genre, 'o4', 'o5', 'o6'] },
    { stage: 'int', items: ['i1', 'i2', 'i3', 'i4', 'i5', 'i6'] },
    { stage: 'idea', items: ['m1', 'm2', 'm3', 'm4'] },
    { stage: 'hom', items: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7'] }
  ].map(s => ({ stage: s.stage, items: s.items.map(id => ({ id, text: q[id] })) }));
}
export const CARD_KEYS = ['m3', 'h1', 'h2', 'h4', 'h5'];
export function qText(id, lang) { return (Q[lang] || Q.ru)[id] || ''; }
