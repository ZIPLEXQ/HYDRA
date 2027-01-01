/* Настройки стола. Одно окно: слева разделы, сверху поиск по всем настройкам сразу.
   me/ключ — только на этом устройстве (VT.pref), all/ключ — для всех за столом (мир, VT.cfg), их видит и меняет ведущий.
   Чтобы добавить настройку: значение по умолчанию в VT.PREF или VT.CFG и одна строка в VT.prefs.ROWS. */
'use strict';
VT.prefs = {
  cur: 'look', q: '', wait: '', size: null,
  // раздел: название, значок, только ведущему, чьё это
  SEC: { look: ['Вид', 'brush'], map: ['Карта', 'map'], roll: ['Броски', 'd20'], fight: ['Бой', 'swords'], snd: ['Звук', 'sound'], light: ['Свет и время', 'sun', 1], rules: ['Правила стола', 'crown', 1], see: ['Что видят игроки', 'reveal', 1], keys: ['Клавиши', 'arrow'], data: ['Мир и память', 'folder', 1] },
  WHO: { look: 'Только на этом устройстве', map: 'Только на этом устройстве', roll: 'Только на этом устройстве', keys: 'Только на этом устройстве', get fight() { return VT.host ? 'Правила действуют для всех за столом' : 'Только на этом устройстве'; }, snd: 'Громкость у каждого своя', rules: 'Действует для всех за столом', light: 'Действует для всех за столом', see: 'Действует для всех за столом', data: 'Мир хранится на этом компьютере' },
  // раздел, ключ, название, подсказка, поле, слова для поиска, условие показа
  ROWS: [
    ['look', 'me/potato', 'Режим картошки', 'Для слабого компьютера: без движения, свечения, теней и узоров. Стены, свет, туман и обзор работают как обычно', { sw: 1 }, 'производительность тормозит лагает слабый пк оптимизация быстрее выключить анимации нагрузка'],
    ['look', 'x/theme', 'Цвета', 'Та же тема, что у листа', { html: () => VT.prefs.themes(), wide: 1 }, 'тема оформление палитра'],
    ['look', 'x/look', 'Рамки', '', { html: () => VT.prefs.looks(), wide: 1 }, 'дизайн стиль панели атлас кузница'],
    ['look', 'x/cursor', 'Курсор', '', { html: () => VT.prefs.cursors(), wide: 1 }, 'мышь указатель меч перчатка перо посох'],
    ['look', 'me/scale', 'Размер интерфейса', '', { rng: [80, 140, 5, '%'] }, 'масштаб крупнее мельче'],
    ['look', 'me/glass', 'Плотность панелей', 'Меньше: карта просвечивает сильнее', { rng: [55, 100, 1, '%'] }, 'прозрачность стекло'],
    ['look', 'x/anim', 'Анимации', 'Панели, ход фишек, вращение кубов. Общая настройка HYDRA', { sw: 1 }, 'движение эффекты'],
    ['look', 'me/hints', 'Подсказки клавиш внизу экрана', '', { sw: 1 }],

    ['map', 'me/bars', 'Полоски хитов', '', { seg: [['always', 'Всегда'], ['hover', 'Под курсором'], ['none', 'Нет']] }, 'здоровье фишка'],
    ['map', 'me/names', 'Имена фишек', '', { seg: [['always', 'Всегда'], ['hover', 'Под курсором'], ['none', 'Нет']] }, 'подписи'],
    ['map', 'me/stFx', 'Состояния на фишке', 'Яд стекает, паутина опутывает. Кружки со значками остаются всегда', { seg: [['move', 'С движением'], ['still', 'Неподвижно'], ['off', 'Только кружки']] }, 'эффекты отравлен опутан анимация'],
    ['map', 'me/pan', 'Двигать карту', 'Средней кнопкой и пробелом с левой можно всегда', { seg: [['right', 'Правой кнопкой'], ['left', 'Левой кнопкой']] }, 'мышь'],
    ['map', 'me/zoomSpeed', 'Скорость колеса', '', { rng: [.4, 2.2, .1, '×'] }, 'масштаб зум'],
    ['map', 'me/invertZoom', 'Колесо в обратную сторону', '', { sw: 1 }, 'масштаб зум'],
    ['map', 'me/moveSpeed', 'Скорость хода фишек', 'Как быстро фишка проходит путь на экране', { rng: [.5, 3, .1, '×'] }, 'анимация движение'],
    ['map', 'me/autoFollow', 'Камера идёт за своей фишкой', 'Когда фишка ушла к краю экрана', { sw: 1 }, 'следить'],
    ['map', 'x/perf', 'Нагрузка на компьютер', 'Готовый набор: четыре настройки ниже и состояния на фишках', { seg: [['low', 'Слабый ПК'], ['mid', 'Обычный'], ['max', 'Мощный']] }, 'производительность тормозит лагает качество'],
    ['map', 'me/fps', 'Кадров в секунду', '', { seg: [[30, '30'], [60, 'Без предела']] }, 'производительность фпс'],
    ['map', 'me/texMax', 'Чёткость больших карт', 'Выше чёткость, больше памяти видеокарты', { seg: [[4096, 'Ниже'], [8192, 'Обычная'], [16384, 'Полная']] }, 'производительность качество текстуры'],
    ['map', 'me/soft', 'Мягкие края света и тени', '', { sw: 1 }, 'производительность'],
    ['map', 'me/flicker', 'Живой огонь', 'Свет факелов и костров дрожит, туман клубится', { sw: 1 }, 'производительность анимация факел'],

    ['snd', '#', 'Громкость'],
    ['snd', 'me/mute', 'Без звука', '', { sw: 1 }, 'выключить тишина громкость'],
    ['snd', 'me/volume', 'Общая громкость', '', { rng: [0, 100, 1, '%'] }, 'звук тише громче'],
    ['snd', 'me/volMus', 'Музыка', '', { rng: [0, 100, 1, '%'] }, 'громкость плейлист'],
    ['snd', 'me/volAmb', 'Фон и звуки на карте', 'Дождь, костёр, таверна', { rng: [0, 100, 1, '%'] }, 'громкость атмосфера эмбиент'],
    ['snd', 'me/volFx', 'Короткие звуки', 'Удары, кубы, двери и быстрые звуки ведущего', { rng: [0, 100, 1, '%'] }, 'громкость эффекты'],
    ['snd', '#', 'Что слышно'],
    ['snd', 'me/sndDice', 'Стук кубов', '', { sw: 1 }, 'бросок'],
    ['snd', 'me/sndHit', 'Удары и заклинания', 'У каждого вида урона свой звук', { sw: 1 }, 'бой урон'],
    ['snd', 'me/sndDoor', 'Двери и факелы', '', { sw: 1 }, 'свет замок'],
    ['snd', 'me/sndStep', 'Шаги', 'Когда фишка идёт по карте', { sw: 1 }, 'ход движение'],
    ['snd', 'me/sndSig', 'Сигналы', 'Ваш ход, новое сообщение, метка на карте', { sw: 1 }, 'уведомления ход пинг'],
    ['snd', '#', 'За столом', 'Для всех', , , () => VT.host],
    ['snd', 'all/sndFade', 'Переход между треками', 'Один затихает, пока другой начинается', { rng: [0, 10, .5, ' с'] }, 'музыка плавно', () => VT.host],
    ['snd', 'all/sndName', 'Игроки видят, что играет', 'Название трека в их меню громкости', { sw: 1 }, 'музыка', () => VT.host],
    ['snd', 'me/sndZip', 'Сжимать тяжёлые файлы', 'Треки дойдут до игроков в несколько раз быстрее. На слух почти не отличить', { sw: 1 }, 'музыка память место opus', () => VT.host],

    ['light', 'all/moon', 'Лунные ночи', 'Под открытым небом ночью тускло, но видно', { sw: 1 }, 'ночь темнота время суток', () => VT.host],
    ['light', 'all/clock', 'Игроки видят часы мира', '', { sw: 1 }, 'время суток', () => VT.host],
    ['light', 'all/burn', 'Факелы догорают', 'Свеча и факел за час, фонарь за шесть. Время идёт в бою и когда вы двигаете часы вперёд', { sw: 1 }, 'фонарь свеча время', () => VT.host],
    ['light', 'all/ownLum', 'Игроки сами зажигают свет', 'Факел, фонарь или свечу у своей фишки', { sw: 1 }, 'фонарь факел права', () => VT.host],
    ['light', 'all/unseen', 'Темнота влияет на удары', 'Кого не видно, по тому помеха. Кто не виден, бьёт с преимуществом', { sw: 1 }, 'бой помеха преимущество туман тьма невидимость', () => VT.host],

    ['roll', 'x/dice', 'Кубы на экране', '', { seg: [['slow', 'Крутятся'], ['fast', 'Быстро'], ['now', 'Сразу итог']] }, 'анимация бросок'],
    ['roll', 'me/pops', 'Чужие броски всплывают', 'Когда лента закрыта. В ленту они попадают всегда', { sw: 1 }, 'чат лента уведомления'],
    ['roll', 'me/hideRolls', 'Мои броски видны только мне', 'Можно менять на ходу над полем ввода', { sw: 1 }, 'скрытые ширма', () => VT.host],
    ['fight', '#', 'Очередь и ход'],
    ['fight', 'all/iniPc', 'Инициатива героев', '', { seg: [['ask', 'Бросают игроки'], ['auto', 'Сразу за всех']] }, 'ход очередь', () => VT.host],
    ['fight', 'all/iniMob', 'Инициатива мобов', 'Одинаковые мобы ходят подряд', { seg: [['group', 'Одна на одинаковых'], ['each', 'У каждого своя']] }, 'ход очередь группа', () => VT.host],
    ['fight', 'all/skipDead', 'Павшие пропускают ход', '', { sw: 1 }, 'смерть очередь', () => VT.host],
    ['fight', 'all/endPc', 'Ход героя после действия', '', { seg: [['btn', 'Кнопкой'], ['auto', 'Кончается сам']] }, 'конец хода', () => VT.host],
    ['fight', 'all/endMob', 'Ход моба после действия', '', { seg: [['btn', 'Кнопкой'], ['auto', 'Кончается сам']] }, 'конец хода', () => VT.host],
    ['fight', '#', 'Когда нельзя', '«Спросить» объясняет причину и даёт кнопку «Всё равно»'],
    ['fight', 'all/speed', 'Кончилось движение', '', { seg: [['ask', 'Спросить'], ['warn', 'Предупредить'], ['stop', 'Игрокам нельзя'], ['off', 'Не следить']] }, 'дальность хода скорость движение рывок ограничения', () => VT.host],
    ['fight', 'all/acts', 'Нет действия, ячейки или заряда', '', { seg: [['ask', 'Спросить'], ['warn', 'Предупредить'], ['stop', 'Игрокам нельзя'], ['off', 'Не следить']] }, 'ограничения бонусное реакция', () => VT.host],
    ['fight', 'all/reach', 'Цель слишком далеко или за укрытием', '', { seg: [['ask', 'Спросить'], ['warn', 'Предупредить'], ['stop', 'Игрокам нельзя'], ['off', 'Не следить']] }, 'дальность дистанция ограничения', () => VT.host],
    ['fight', 'all/order', 'Чужой ход', '', { seg: [['ask', 'Спросить'], ['warn', 'Предупредить'], ['stop', 'Игрокам нельзя'], ['off', 'Не следить']] }, 'инициатива очередь ограничения', () => VT.host],
    ['fight', '#', 'Удар'],
    ['fight', 'all/auto', 'Расчёт удара', 'Попадание, урон с сопротивлениями, хиты и состояния', { seg: [['full', 'Сразу'], ['ask', 'После моего «Применить»'], ['off', 'Только кубы']] }, 'урон хиты автоматически попадание', () => VT.host],
    ['fight', 'all/traps', 'Игрок зашёл в ловушку или на поверхность', 'Фишки, которые двигаете вы сами, всегда ждут вашей кнопки', { seg: [['auto', 'Срабатывает сама'], ['ask', 'По моей кнопке']] }, 'ловушка капкан яма портал поверхность лёд огонь', () => VT.host],
    ['fight', 'all/trapSee', 'Герой замечает ловушку', 'Пассивная Внимательность и броски поиска', { seg: [['ask', 'Спросить меня'], ['auto', 'Показать сразу'], ['off', 'Не следить']] }, 'ловушка поиск пассивная', () => VT.host],
    ['fight', 'all/condAdv', 'Преимущество и помеха сами', 'От состояний, дальней дистанции и врага вплотную', { sw: 1 }, 'состояния автоматически', () => VT.host],
    ['fight', 'all/cover', 'Укрытие от стен', '+2 или +5 к КД и спасброскам Ловкости', { sw: 1 }, 'стены кд', () => VT.host],
    ['fight', 'all/coverTok', 'Укрытие от фишек', 'Тот, кто стоит на пути, даёт цели +2 к КД', { sw: 1 }, 'союзник на линии кд стрельба', () => VT.host && VT.cfg('cover')],
    ['fight', 'all/crit', 'Критический удар', '', { seg: [['dbl', 'Кубов вдвое больше'], ['max', 'Кубы плюс максимум'], ['all', 'Весь урон вдвое']] }, 'крит двадцать', () => VT.host],
    ['fight', 'all/areaRule', 'Область задевает, если накрыла', '', { seg: [['center', 'Центр клетки'], ['any', 'Хотя бы край']] }, 'конус сфера шаблон', () => VT.host],
    ['fight', 'all/opp', 'Атака по возможности', 'Вопрос на экране: враг вышел из досягаемости, черты «Страж» и «Мастер древкового оружия»', { sw: 1 }, 'реакция отход вдогонку провоцированная провоцировать страж древковое', () => VT.host],
    ['fight', '#', 'Спасброски и хиты'],
    ['fight', 'all/saveHero', 'Спасброски героев', 'Если игрока нет за столом, бросок делаю сразу', { seg: [['ask', 'Бросает игрок'], ['auto', 'Сразу за него']] }, 'спасбросок игроки', () => VT.host],
    ['fight', 'all/concAsk', 'Концентрация после урона', '', { seg: [['ask', 'Бросает игрок'], ['auto', 'Сразу'], ['off', 'Не проверять']] }, 'заклинание урон', () => VT.host],
    ['fight', 'all/zero', 'Герой без хитов теряет сознание', 'Состояние появится само и снимется лечением', { sw: 1 }, 'смерть ноль без сознания', () => VT.host],
    ['fight', '#', 'Что видят игроки'],
    ['fight', 'all/mobRoll', 'Что игроки видят у противников', 'Карточка удара в ленте', { seg: [['all', 'Весь бросок'], ['res', 'Попал или мимо'], ['none', 'Ничего']] }, 'скрыть броски', () => VT.host],
    ['fight', 'all/fate', 'Игрок видит, прошла ли проверка', 'Когда вы попросили бросок и назначили сложность. Само число не показывается', { sw: 1 }, 'успех провал исход сложность', () => VT.host],
    ['fight', 'all/showAc', 'Показывать КД и сопротивления противников', '', { sw: 1 }, 'скрыть кд', () => VT.host],
    ['fight', '#', 'Управление', 'Только на этом устройстве'],
    ['fight', 'me/confirm', 'Подтверждать действия', 'Удары, заклинания, заряды и зелья. Спасает от случайных щелчков', { sw: 1 }, 'подтверждение действие', () => !VT.host],
    ['fight', 'me/gmAsk', 'Подтверждать мои удары', 'Кубы полетят только после кнопки «Ударить»', { sw: 1 }, 'случайно вопрос', () => VT.host],
    ['fight', 'me/dmg', 'Подтверждать урон', 'Кнопка посреди экрана после попадания. Мимо — кубы урона не летят', { seg: [['btn', 'По моей кнопке'], ['auto', 'Сам, после паузы']] }, 'подтверждение после попадания кубы бросок урон автоматически пауза'],
    ['fight', 'me/dmgT', 'Пауза перед уроном', '', { seg: [[800, 'Короткая'], [1600, 'Обычная'], [3000, 'Долгая']] }, 'кубы бросок урон скорость', () => VT.pref.dmg === 'auto'],
    ['fight', 'me/dieAt', 'Где показывать броски и вопросы', '', { seg: [['mid', 'По центру'], ['low', 'Внизу, мельче']] }, 'кубы место экран реакция урон'],
    ['fight', 'me/multi', 'Мультиатака', '', { seg: [['pick', 'Выбираю удары и цели'], ['auto', 'Только цель']] }, 'удары комбинация моб подтверждение'],
    ['fight', 'me/bar', 'Панель действий внизу', 'Удары, магия и умения выбранной фишки', { sw: 1 }, 'быстрые действия кнопки хотбар'],
    ['fight', 'me/barNum', 'Цифры на кнопках панели', 'Клавиши 1–9 работают и без них', { sw: 1 }, 'клавиши хотбар', () => VT.pref.bar],
    ['fight', 'me/aimPre', 'Подставлять цель', 'Прошлую или единственную рядом. Перед ударом всё равно спрошу', { sw: 1 }, 'цель сама автоматически'],
    ['fight', 'me/turnCam', 'Камера к тому, кто ходит', 'Только если его не видно на экране', { seg: [['all', 'Всегда'], ['mine', 'В мой ход'], ['off', 'Нет']] }, 'ход следить'],
    ['fight', 'me/turnSel', 'Выбирать того, кто ходит', '', { sw: 1 }, 'ход фишка', () => VT.host],
    ['fight', 'me/turnBan', 'Крупная надпись «Ваш ход»', '', { sw: 1 }, 'ход напоминание', () => !VT.host],

    ['rules', 'all/ownMove', 'Игроки двигают свои фишки', '', { sw: 1 }, 'движение права'],
    ['rules', 'all/walls', 'Стены и закрытые двери не пускают', 'Героев всегда, мобов ведущий может переставить. С Alt ведущий проведёт насквозь любого', { sw: 1 }, 'движение'],
    ['rules', 'all/smart', 'Путь сам обходит стены', '', { sw: 1 }, 'движение'],
    ['rules', 'all/follow', 'Герои переходят на новую сцену сами', 'Вместе с игроками, когда вы ведёте партию дальше', { sw: 1 }, 'сцены карта'],
    ['rules', 'all/doors', 'Кто открывает двери', '', { seg: [['near', 'Кто рядом'], ['any', 'Кто видит'], ['gm', 'Ведущий']] }, 'двери'],
    ['rules', 'all/doorDist', 'Рядом с дверью это', '', { num: 'фт' }, 'двери расстояние', () => VT.cfg('doors') === 'near'],
    ['rules', 'all/leaf', 'Вид дверей', '', { seg: [['wood', 'Дерево'], ['iron', 'Железо'], ['stone', 'Камень'], ['none', 'Значок']] }, 'двери рисунок створки'],
    ['rules', 'all/mobHp', 'Хиты новых мобов', '', { seg: [['avg', 'Среднее'], ['roll', 'Бросить кубы']] }, 'нпс бестиарий здоровье'],
    ['rules', 'all/dead', 'Отмечать павших', 'На нуле хитов фишка гаснет', { sw: 1 }, 'смерть череп'],

    ['see', 'all/title', 'Название новой сцены на экране', 'Крупно, на три секунды', { sw: 1 }, 'сцена переход заставка'],
    ['see', 'all/share', 'Общее зрение партии', 'Каждый видит то, что видят остальные герои', { sw: 1 }, 'обзор туман'],
    ['see', 'all/hpPc', 'Хиты героев', '', { seg: [['all', 'Полоска'], ['words', 'Словами'], ['none', 'Скрыты']] }, 'здоровье'],
    ['see', 'all/hpAlly', 'Хиты союзников', '', { seg: [['all', 'Полоска'], ['words', 'Словами'], ['none', 'Скрыты']] }, 'здоровье'],
    ['see', 'all/hpFoe', 'Состояние противников', 'Словами: шесть стадий от «Здоров» до «При смерти», когда игрок наводит на фишку', { seg: [['all', 'Полоска'], ['words', 'Словами'], ['none', 'Скрыто']] }, 'здоровье мобы хиты ранен'],
    ['see', 'all/nameFoe', 'Имена противников', 'Выключено: игроки видят только картинку', { sw: 1 }, 'мобы скрыть'],
    ['see', 'all/rulers', 'Линейки и пути видны всем', '', { sw: 1 }, 'измерение'],
    ['see', 'all/plPics', 'Игроки кидают картинки в чат', 'До 3 МБ каждая', { sw: 1 }, 'сообщения изображения'],
    ['see', 'all/plFx', 'Игроки запускают анимации', 'Инструмент «Анимации» появится и у них', { sw: 1 }, 'эффекты удары заклинания', () => VT.host],
    ['see', 'all/plHop', 'Игроки телепортируют свою фишку', 'Анимацией «Телепорт», туда, куда видно. Скорость не тратится', { sw: 1 }, 'телепортация туманный шаг перенос', () => VT.host && VT.cfg('plFx')],
    ['see', 'all/pings', 'Игроки могут показать место на карте', 'Alt и щелчок', { sw: 1 }, 'пинг указатель'],
    ['see', 'all/focus', 'Ваш показ места двигает камеру игроков', 'Alt, Shift и щелчок', { sw: 1 }, 'пинг камера'],

    ['data', 'x/name', 'Название мира', '', { btn: ['Переименовать', 'ren'] }],
    ['data', 'x/baks', 'Резервные копии', 'Делаются сами, пока вы играете', { btn: ['Открыть', 'baks'] }, 'восстановить бэкап'],
    ['data', 'x/exp', 'Мир в один файл', 'Со всеми картами и картинками: для переноса или на память', { btn: ['Сохранить', 'exp'] }, 'экспорт перенести'],
    ['data', 'x/size', 'Картинки и звуки на этом компьютере', '', { html: () => VT.prefs.space() }, 'место память размер очистить'],
    ['data', 'x/own', 'Свой сервер вместо облака', 'Если облако недоступно: tools\\room.cmd', { btn: ['Подключить', 'own'] }, 'хостинг нгрок туннель'],
  ],
  open(sec) { if (sec) { this.cur = sec; this.q = ''; } this.wait = ''; if (VT.hero.shown) VT.hero.close(); VT.find.close(); this.count(); const S = this; VT.ui.win('prefs', { title: 'Настройки', icon: 'gear', cls: 'vw-pf', w: 860, h: 640, draw: () => S.draw(), set: (k, v, live) => S.set(k, v, live), act: S.act, close: () => { S.wait = ''; } }); },
  secs() { return Object.keys(this.SEC).filter(k => !this.SEC[k][2] || (VT.host && VT.w)); },
  // «#» вместо ключа: заголовок группы, виден, только если групп с настройками больше одной
  // чем сейчас распоряжается «Режим картошки», того в списке нет
  LOWS: ['x/perf', 'x/look', 'x/anim', 'x/dice', 'me/moveSpeed'],
  rows(sec) { const low = VT.pref.potato, L = this.ROWS.filter(r => r[0] === sec && (!r[6] || r[6]()) && !(low && (this.LOWS.includes(r[1]) || (r[1].startsWith('me/') && r[1].slice(3) in VT.LOW)))).filter((r, i, A) => r[1] !== '#' || (A[i + 1] && A[i + 1][1] !== '#')); return L.filter(r => r[1] === '#').length > 1 ? L : L.filter(r => r[1] !== '#'); },
  get(k) { const [a, b] = k.split('/'); return a === 'me' ? VT.pref[b] : a === 'all' ? VT.cfg(b) : b === 'anim' ? Anim.on : b === 'dice' ? Anim.spd : b === 'perf' ? Object.keys(this.PERF).find(p => Object.entries(this.PERF[p]).every(([x, y]) => VT.pref[x] === y)) || '' : ''; },
  PERF: { low: { fps: 30, texMax: 4096, soft: false, flicker: false, stFx: 'still' }, mid: { fps: 60, texMax: 8192, soft: true, flicker: true, stFx: 'move' }, max: { fps: 60, texMax: 16384, soft: true, flicker: true, stFx: 'move' } },
  set(k, v, live) {
    if (k === 'q') { this.q = v; return VT.ui.redraw('prefs'); } if (live && !/^me\/(glass|vol)/.test(k)) return; const [a, b] = k.split('/'), r = this.ROWS.find(x => x[1] === k); if (v == null) return;
    if (a === 'me') VT.setPref(b, v); else if (a === 'all') { if (!VT.host) return; VT.patch([['cfg/' + b, b === 'doorDist' ? clamp(+v || 0, 0, 1000) : v]], { undo: 'настройка: ' + r[2].toLowerCase(), grp: 'cfg' + b }); }
    else if (b === 'anim') { Anim.set(v); if (v) for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); } else if (b === 'dice') Anim.setSpd(v); else if (b === 'perf') for (const [x, y] of Object.entries(this.PERF[v])) VT.setPref(x, y); else if (b === 'look' || b === 'cursor') VT.setPref(b, v);
    if (!live) { VT.ui.redraw('prefs'); if (k === 'me/volFx') VT.snd.shot('dice'); }
  },

  /* ---------- окно ---------- */
  ctl([, k, , , c]) {
    const U = VT.ui, v = this.get(k); if (c.html) return c.html(); if (c.sw) return `<label class="vsw"><input type="checkbox" data-set="${k}"${v ? ' checked' : ''} aria-label="Включить"><i></i></label>`; if (c.seg) return U.seg(k, c.seg, v); if (c.rng) return U.rng(k, v, c.rng[0], c.rng[1], c.rng[2], '', c.rng[3]); if (c.num) return U.num(k, v, '', c.num); if (c.btn) return `<button class="vb sm" data-a="${c.btn[1]}">${c.btn[0]}</button>`; return '';
  },
  row(r, q) { if (r[1] === '#') return `<h5 class="pf-g">${esc(r[2])}${r[3] ? `<small>${esc(r[3])}</small>` : ''}</h5>`; const h = r[3] || '', mk = s => q ? gsMark(s, q) : esc(s); return `<div class="pf-r${r[4].wide ? ' wide' : ''}"><div><b>${mk(r[2])}</b>${h ? `<small>${esc(h)}</small>` : ''}</div>${this.ctl(r)}</div>`; },
  draw() {
    const S = this.secs(), q = libLow(this.q).trim(); if (!S.includes(this.cur)) this.cur = S[0]; const nav = `<nav class="pf-n" data-slide="pfn"><label class="pf-q">${VT.i('search')}<input data-f="pfq" data-set="q" data-live value="${esc(this.q)}" placeholder="Найти настройку" autocomplete="off" spellcheck="false" aria-label="Найти настройку"></label>${S.map(k => `<button class="${!q && k === this.cur ? 'on' : ''}" data-a="sec" data-v="${k}">${VT.i(this.SEC[k][1])}<span>${this.SEC[k][0]}</span></button>`).join('')}</nav>`;
    if (!q) return `${nav}<div class="pf-b" data-sc="pf-${this.cur}"><header><h4>${this.SEC[this.cur][0]}</h4><small>${this.WHO[this.cur]}</small></header>${this.cur === 'keys' ? this.keys() : this.rows(this.cur).map(r => this.row(r)).join('')}</div>`;
    const ws = q.split(/\s+/), hit = r => { if (r[1] === '#') return false; const t = libLow([r[2], r[3], r[5] || '', this.SEC[r[0]][0], ...(r[4].seg || []).map(x => x[1])].join(' ')); return ws.every(w => t.includes(w)); }, G = S.map(k => [k, k === 'keys' ? this.keys(ws) : this.rows(k).filter(hit).map(r => this.row(r, ws.length === 1 ? q : '')).join('')]).filter(g => g[1]);
    return `${nav}<div class="pf-b" data-sc="pf-q">${G.map(([k, h]) => `<header><h4>${this.SEC[k][0]}</h4><small>${this.WHO[k]}</small></header>${h}`).join('') || VT.ui.empty('search', 'Такой настройки нет. Попробуйте другое слово.')}</div>`;
  },
  // образец темы сам берёт её цвета из css/app.css
  themes() { return `<div class="pf-th">${THEMES.map(t => `<button data-theme="${t.id}" class="${t.id === App.theme ? 'on' : ''}" data-a="theme" data-v="${t.id}"><span><i></i><i></i><i></i></span><b>${esc(t.name)}</b><small>${esc(t.hint)}</small></button>`).join('')}</div>`; },
  looks() {
    const L = { atlas: ['Атлас', '<path d="M12.500 2.500h95a10 10 0 0 0 10 10v31a10 10 0 0 0-10 10h-95a10 10 0 0 0-10-10v-31a10 10 0 0 0 10-10z"/><path opacity=".4" d="M16 6.500h88a13 13 0 0 0 9.500 9.500v24a13 13 0 0 0-9.500 9.500H16A13 13 0 0 0 6.500 40V16A13 13 0 0 0 16 6.500z"/>'], forge: ['Кузница', '<rect x="2.500" y="2.500" width="115" height="51" rx="13"/>'], plain: ['Простые', '<rect x="2.500" y="2.500" width="115" height="51" rx="5" opacity=".6"/>'] };
    return `<div class="pf-lk">${Object.entries(L).map(([k, [n, d]]) => `<button class="${VT.pref.look === k ? 'on' : ''}" data-a="look" data-v="${k}"><svg viewBox="0 0 120 56" fill="none" stroke="currentColor" aria-hidden="true">${d}<path d="M22 22h34M22 31h52" stroke-width="2.500" opacity=".35" stroke-linecap="round"/></svg><b>${n}</b></button>`).join('')}</div>`;
  },
  cursors() { const L = { blade: 'Клинок', glove: 'Стрела', quill: 'Перо', staff: 'Посох', sys: 'Обычный' }; return `<div class="pf-cu">${Object.entries(L).map(([k, n]) => `<button class="${VT.pref.cursor === k ? 'on' : ''}" data-a="cursor" data-v="${k}"><svg viewBox="0 0 32 32" fill="none" stroke-linecap="round" aria-hidden="true">${VT.CUR[k]?.a[0] || '<path d="M5 3v20.500l5.500-5 3.500 8.500 4-1.700-3.500-8.300H22z" fill="#fff" stroke="#111" stroke-width="1.500" stroke-linejoin="round"/>'}</svg><b>${n}</b></button>`).join('')}</div>`; },
  async count() { try { const L = await VT.db.all('assets'); this.size = { n: L.length, b: L.reduce((s, a) => s + (a.blob?.size || 0), 0) }; } catch { this.size = null; } VT.ui.redraw('prefs'); },
  space() { const s = this.size; return `<span class="pf-sz">${s ? `<b>${s.n}</b> ${VT.plural(s.n, 'файл', 'файла', 'файлов')}, ${VT.fmtFt(Math.round(s.b / 1e5) / 10)} МБ` : 'считаю…'}</span><button class="vb sm" data-a="sweep" data-tip="Удалить картинки и звуки, которых нет ни в одном мире и ни в одной копии">Убрать лишние</button>`; },

  /* ---------- клавиши ---------- */
  KG: [['Инструменты', ['arrow', 'ruler', 'fog', 'walls', 'lights', 'sounds', 'traps', 'terr', 'vfx', 'vfxQ', 'grid']], ['Поиск и панели', ['find', 'side', 'chat', 'sheet', 'prefs', 'help']], ['Звук', ['mute', 'mplay']], ['Бой', ['next', 'fight', ...Array.from({ length: 9 }, (_, i) => 'b' + (i + 1))]], ['Карта', ['lum', 'clock', 'center', 'fit', 'eyes', 'zin', 'zout', 'target']], ['Фишки', ['hp', 'hide', 'lock', 'dup', 'copy', 'paste', 'del', 'all', 'undo', 'redo']], ['Шаг выбранной фишкой', ['mvUp', 'mvDown', 'mvLeft', 'mvRight']]],
  MOUSE: [['Правая кнопка', 'двигать карту, щелчок открывает меню'], ['Колесо', 'ближе и дальше'], ['Alt и щелчок', 'показать место всем'], ['Удержать левую', 'то же самое'], ['Пробел в пути', 'поворот пути'], ['Shift и колесо', 'повернуть фишку'], ['Двойной щелчок', 'лист фишки или статблок'], ['Shift при броске', 'преимущество, Ctrl: помеха']],
  keys(ws) {
    const ok = id => VT.keys[id] && (!VT.keys[id].gm || VT.host) && (!ws || ws.every(w => libLow(VT.keys[id].n + ' ' + VT.keyName(VT.keyOf(id)) + ' клавиша').includes(w))), one = id => { const k = VT.keyOf(id), my = VT.pref.keys[id] !== undefined, w = this.wait === id; return `<div class="pf-k"><span>${esc(VT.keys[id].n.replace(/^Шаг: /, ''))}</span>${my && !w ? `<button class="vi" data-a="keyBack" data-v="${id}" data-tip="Вернуть ${esc(VT.keyName(VT.keys[id].k) || 'как было')}" aria-label="Вернуть">${VT.i('undo')}</button>` : ''}<button class="pf-kb${w ? ' wait' : ''}${k ? '' : ' no'}" data-a="key" data-v="${id}">${w ? 'Нажмите…' : k ? esc(VT.keyName(k)) : 'нет'}</button></div>`; };
    const G = this.KG.map(([n, L]) => [n, L.filter(ok)]).filter(g => g[1].length); if (ws) return G.length ? `<div class="pf-kg">${G.flatMap(g => g[1]).map(one).join('')}</div>` : '';
    return `<p class="vhint">Щёлкните по клавише и нажмите новую. Раскладка не важна.</p>${G.map(([n, L]) => `<h5>${n}</h5><div class="pf-kg">${L.map(one).join('')}</div>`).join('')}<h5>Мышь</h5><dl class="pf-m">${this.MOUSE.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>${Object.keys(VT.pref.keys).length ? `<button class="vb sm" data-a="keysBack">Вернуть все клавиши</button>` : ''}`;
  },
  put(id, k) {
    const K = { ...VT.pref.keys }, was = k && Object.keys(VT.keys).find(x => x !== id && !VT.keys[x].hid && VT.keyOf(x) === k); if (was) { K[was] = ''; toast(`${VT.keyName(k)} раньше было у «${VT.keys[was].n}», теперь там пусто`); } if (k === VT.keys[id].k) delete K[id]; else K[id] = k; VT.setPref('keys', K);
  },
  // ловим следующее нажатие раньше самого стола
  catch(id) {
    this.wait = id; const off = () => { window.removeEventListener('keydown', f, true); window.removeEventListener('pointerdown', p, true); }, p = () => { off(); if (this.wait === id) { this.wait = ''; VT.ui.redraw('prefs'); } }, f = e => { const k = VT.combo(e); e.preventDefault(); e.stopImmediatePropagation(); if (!k || this.wait !== id) return; off(); this.wait = ''; if (k !== 'Escape') this.put(id, k); VT.ui.redraw('prefs'); };
    window.addEventListener('keydown', f, true); setTimeout(() => window.addEventListener('pointerdown', p, true));
  },
  act: {
    sec(b) { VT.prefs.cur = b.dataset.v; VT.prefs.q = ''; VT.ui.put('pfq', ''); }, theme(b) { App.setTheme(b.dataset.v); VT.ui.look(); VT.draw('top', 'tools', 'side'); }, look(b) { VT.setPref('look', b.dataset.v); }, cursor(b) { VT.setPref('cursor', b.dataset.v); },
    key(b) { VT.prefs.catch(b.dataset.v); }, keyBack(b) { const id = b.dataset.v; VT.prefs.put(id, VT.keys[id].k); }, keysBack() { VT.setPref('keys', {}); },
    async ren() { const n = await VT.ui.prompt('Название мира', VT.w.name); if (n) { VT.patch([['name', n]], { undo: 'название мира' }); VT.draw('top'); } }, baks() { VT.backWin(); return 'stay'; }, exp() { VT.exportWorld(); return 'stay'; }, own() { VT.ownWin(); return 'stay'; },
    async sweep() { const { n, b } = await VT.assets.sweep(); toast(n ? `Убрано: ${n} ${VT.plural(n, 'файл', 'файла', 'файлов')}, освободилось ${VT.fmtFt(Math.round(b / 1e5) / 10)} МБ` : 'Лишнего нет'); VT.prefs.count(); },
  },
};
VT.sub('patch', ({ paths }) => { if (VT.ui.wins.has('prefs') && paths.some(p => p === 'name' || p.startsWith('cfg'))) VT.ui.redraw('prefs'); });
VT.sub('pref', k => { if ((k === 'texMax' || (k === 'potato' && VT.LOW.texMax !== (VT.mine.texMax ?? VT.PREF.texMax))) && VT.s?.img) { VT.stage.gl?.drop(VT.s.img); VT.stage.kick(); } if (k === 'hideRolls' && VT.host) { VT.chat.to = VT.pref.hideRolls ? 'gm' : ''; VT.draw('side'); } });
// камера идёт за своей фишкой, если та ушла к краю
VT.sub('arrived', t => { if (!VT.pref.autoFollow || !t || VT.hero.shown || !(VT.host ? VT.stage.sel.has(t.id) && VT.stage.sel.size === 1 : VT.myToks().some(x => x.id === t.id))) return; const S = VT.stage, f = S.free(), x = S.sx(t.x), y = S.sy(t.y), m = 70; if (x < f.l + m || y < f.t + m || x > S.W - f.r - m || y > S.H - f.b - m) S.look({ x: t.x, y: t.y }); });
