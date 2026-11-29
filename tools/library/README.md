# Сборка библиотеки (dnd.su, 5e 2014)

Данные в `data/spells.js` и `data/classes.js` собраны этими скриптами из страниц dnd.su.
Не редактируйте их вручную: при пересборке правки пропадут.

1. Скачать страницы (по 1 запросу в 2 секунды) в отдельную папку, например `dl/spells/<id>.html`
   по списку `https://dnd.su/spells/N-…/` из `https://dnd.su/sitemap.xml`,
   и `dl/classes/<id-slug>.html` для `/class/…` и `/homebrew/class/…`.
2. `node tools/library/spells.js dl/spells data/spells.js tools/library/rep_spells.txt`
3. `node tools/library/classes.js dl/classes data/classes.js tools/library/rep_classes.txt`

Объём: все официальные заклинания; у 13 основных классов только официальные подклассы
(всё до блока «Unearthed Arcana & Unofficial»); 12 homebrew-классов целиком; 3 класса-напарника.
Отчёты о сборке лежат рядом (`rep_*.txt`).

## Предметы
`node tools/library/items.js <папка со страницами> data/items.js tools/library/rep_items.txt` — страницы перечислены в шапке скрипта.
Результат: `window.LIB.items` (оружие 37, доспехи 13, зелья лечения 4, яды 14, снаряжение и инструменты 142) и `window.LIB.weaponProps` (описания свойств оружия).

## Редакция 2024 (5.5e)
Источник — раздел 2024 сайта (next.dnd.su).
1. `node tools/library/dl24.js <папка>` — скачать классы, заклинания, черты, предыстории, виды и оружие (1,5 с на запрос).
2. `node tools/library/data24.js <папка> data/lib24.js tools/library/rep_24.txt` — собрать `window.LIB24`.

Как это используется: `js/edition.js` подменяет `LIB.classes` и `LIB.spells` под редакцию открытого персонажа.
В 2024: 13 классов 2024 + их подклассы и подклассы 2014 (раздел «Из 2014», умения до 3-го уровня — на 3-м);
homebrew-классы 2014 переведены на 2024 (подкласс с 3-го, на 19-м эпический дар); заклинание 2024 заменяет
своё 2014 (по ссылке на 5e14), остальные заклинания 2014 остаются.
Посмотреть лист локально: `node tools/serve.js` → http://localhost:8765
