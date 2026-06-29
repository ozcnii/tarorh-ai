# Liquid Glass — исследование для Темы 5 v2

> Ресёрч Apple Liquid Glass (iOS 26 / macOS Tahoe, WWDC 2025): спеки, библиотеки,
> CSS-рецепт, промт для генерации. Собрано 29.06.2026 под Тему 5 `v2-5-glass-liquid`.
> Источники проиндексированы в KB (см. внизу).

---

## 1. Что такое Apple Liquid Glass (канон)

- Динамический **материал**: оптическое поведение (отражение + преломление) +
  «жидкая» анимация. Не просто `backdrop-filter: blur()`.
- **Lensing/refraction** — фон искажается («преломляется»), проходя сквозь стекло.
- Внешний вид меняется от **размера/толщины**: крупные поверхности «толще»,
  с более глубокой тенью.
- Это **отдельный слой** для контролов/навигации, фокусирует внимание на контенте.
- Apple даёт **нативные фреймворки** (SwiftUI/UIKit/AppKit); на вебе — комьюнити-рекреации.

Ключ: настоящее стекло ≠ blur. Нужна **рефракция** (искажение фона).

---

## 2. Библиотеки (npm)

### 2.1. `@samasante/liquid-glass` — рекомендована для проде (cross-browser)

> Headless React-линза, преломляющая **живой DOM** (текст выделяется, ссылки кликаются).
> Chrome + Safari + Firefox. **Zero runtime deps**, React — peer.

```bash
npm i @samasante/liquid-glass   # react, react-dom — peer deps
```
```tsx
import { Glass } from "@samasante/liquid-glass";

<Glass optics={{ dispersion: 0.8, frost: 4 }}>
  <Card />
</Glass>
```

**Как работает:** signed-distance field → displacement map (R/G = X/Y смещение,
B = specular mask) → SVG `feDisplacementMap` + 3-pass RGB split (хроматическая
аберрация). Движение — лёгкие motion-values, пишутся в кадр без ре-рендера React.

**API оптики (`optics={{...}}`):**
| Параметр | Что |
|----------|-----|
| `strength` | сила преломления (0–1 от размера) |
| `depth` | глубина изгиба от края (0–1), гейтит `curvature` |
| `curvature` | выпуклый купол-«лупа» (0–1) |
| `dispersion` | хроматическая аберрация |
| `bend` / `bendWidth` | «жидкая губа» по контуру |
| `sheen`, `sheenWidth`, `sheenFalloff`, `sheenAngle`, `specular` | направленный блик |
| `glow`, `glowSpread`, `glowFalloff` | мягкое внутреннее свечение |
| `frost`, `brightness`, `splay` | заморозка, вуаль, угловой разлёт |

**Props:** `children`/`refract` (что преломлять), `behind` (заливка края), `width`/`height`/`size`,
`radius`, `center={{x,y}}` (движущаяся линза: thumb слайдера), `filterResolution` (Chromium supersample),
`live` (ре-растер каждый кадр для самоанимирующегося контента).

**Преимущество для нас:** работает в **Safari/iOS** — критично, т.к. Telegram на iOS = WKWebView.
SVG-`backdrop-filter:url()` там не работает, а samasante обходит через WebGL/DOM-гибрид.

### 2.2. `@sohumsuthar/liquid-glass` — 4-layer CSS-архитектура + HTML-классы

> 4-слойная архитектура, физико-based SVG-рефракция, performance-gates, control dock.
> **Рефракция Chrome-only** (Safari/Firefox → fallback на blur). Есть HTML-классы
> (framework-agnostic) — можно без React.

```bash
npm install @sohumsuthar/liquid-glass
```
```html
<!-- чистый HTML, без React -->
<div class="liquid-glass">
  <div class="liquid-glass-effect"></div>   <!-- layer 0: blur + refraction -->
  <div class="liquid-glass-tint"></div>     <!-- layer 1: base tint -->
  <div class="liquid-glass-shine"></div>    <!-- layer 2: rim/specular -->
  <div class="liquid-glass-content">…</div> <!-- layer 3: контент -->
</div>
```

**Почему 4 слоя:** один `backdrop-filter` не может одновременно blur + tint + rim + контент;
каждый слой — свой z-index/blend/composition.

**CSS-модули:** `core` (4-layer + glass-off + touch gates), `nav`, `effects` (cursor spotlight,
scroll reveal, velocity squash), `dock`, `utils`. **Есть SKILL.md** (LLM-читаемый скилл).

---

## 3. CSS-only рецепт (webtricks) — для мокапа без библиотек

### 3.1. Слои 0 + 1 + 2 (работает везде)

- **Layer 0 (frost):** `backdrop-filter: blur(...) saturate(...) brightness(...)`.
- **Layer 1 (tint):** полупрозрачная заливка, видимая на чёрном.
- **Layer 2 (lit bezel — ключевой рецепт):** 4 stacked `inset box-shadow`:

```css
box-shadow:
  inset 0 0 0 1px rgba(255,255,255,0.06),      /* 1px кольцо */
  inset 0 0 6px 0 rgba(255,255,255,0.04),      /* растушёванное свечение */
  inset 0 2px 4px -2px rgba(255,255,255,0.18), /* верхний specular */
  inset 0 -2px 4px -2px rgba(0,0,0,0.25);      /* нижняя тень */
```

> **Асимметрия верх:низ = 0.18 : 0.25 ≈ 1 : 1.4** — это даёт **выпуклость** (convex),
> стекло читается объёмным, а не плоским. Инвертировать для concave, равные — для плоского.

### 3.2. Layer 3 — настоящая рефракция (Chromium-only, @supports-gate)

```html
<svg width="0" height="0" style="position:absolute">
  <filter id="liquid" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.008 0.008"
                  numOctaves="2" seed="4" result="noise"/>
    <feGaussianBlur in="noise" stdDeviation="2" result="blurred"/>
    <feDisplacementMap in="SourceGraphic" in2="blurred" scale="60"
                       xChannelSelector="R" yChannelSelector="G"/>
  </filter>
</svg>
```
```css
@supports (backdrop-filter: url(#liquid)) {
  .liquid-glass { backdrop-filter: blur(2px) url(#liquid); }
}
```

R-канал шума сдвигает пиксели по X, G — по Y; `scale` — дальность. `feTurbulence` →
можно заменить на `feImage` с hand-painted PNG для контролируемого искажения.

⚠️ `backdrop-filter: url()` работает **только в Chromium**. Тяжёлые фильтры — FPS-просадки
на слабых; не вешать на большие скроллящиеся поверхности.

---

## 4. Performance / touch-gates (обязательно)

На `(hover: none)` / `(pointer: coarse)` (мобайл — наш кейс):
- cursor spotlight → скрыт
- scroll reveal → элементы видны сразу, без анимации
- per-glass cursor glow → скрыт
- scroll-velocity squash → отключено
- particle canvas → скрыт
- `content-visibility` → вернуть `visible`
- blur держать лёгкий (~2px)

`@media (prefers-reduced-motion: reduce)` → только instant-fade (уже в нашем ядре §5).

---

## 5. Ограничения для Telegram Mini App (важно)

Telegram Mini App работает в WebView:
- **iOS = WKWebView (Safari engine):** `backdrop-filter: url()` НЕ работает → рефракция
  через чистый SVG-фильтр не получится. Нужен **`@samasante/liquid-glass`** (WebGL/DOM-гибрид).
- **Android = Chromium WebView:** работает и SVG-refraction, и samasante.
- **Desktop:** зависит от системы.

**Вывод:** для прода бери `@samasante/liquid-glass`. Для **мокапа** (скрин в Chrome) —
можно CSS + SVG `feDisplacementMap` (Chromium), выглядит «настояще» на скриншоте.

---

## 6. Промт для генерации экранов Темы 5 (СКИЛЛ)

Копировать целиком, подставить `{экран}`. Расширяет базовый промт из `design-system-v2.md` §8.

```
Ты — senior product designer taroth (Telegram Mini App «Матрица Судьбы», ЦА 14–45,
«цифровое святилище»). Сгенерируй экран {экран} в ТЕМЕ «liquid» — Apple Liquid Glass
(iOS 26 / macOS Tahoe, WWDC 2025) aesthetic.

ЯДРО (design-system-v2.md §1–§5): обязательно. P1 святилище, P2 ≤3 действия, P3
прогрессивное раскрытие, P5 результат=герой, P6 нативные TG-паттерны, P7 состояния,
P8 тёмная тема. Motion §4. Доступность §5.

ТЕМА «liquid» — материал Liquid Glass:
- настоящее стекло = blur + РЕФРАКЦИЯ (искажение фона), не просто матовое.
- выпуклый lit bezel: 4 inset box-shadow с асимметрией верх:низ ≈ 1:1.4:
    inset 0 0 0 1px rgba(255,255,255,.06),
    inset 0 0 6px 0 rgba(255,255,255,.04),
    inset 0 2px 4px -2px rgba(255,255,255,.18),
    inset 0 -2px 4px -2px rgba(0,0,0,.25)
- толщина зависит от размера (крупные поверхности «глубже», тень глубже).
- фон — nebula-градиент + дышащие мягкие радиальные свечения (drift-анимация).
- палитра: глубокий фиолет #080510, золото-град #fbecbe→#b98a35, неон-фиолет #b888ff.
- шрифты: Cormorant Garamond (serif) + Manrope (sans). Курсивные акценты золотом.
- радиус 20–24px, мягкое стекло.
- иконки: тонкие линии + лёгкое свечение (drop-shadow).
- motion-feel ethereal-floating: матрица проявляется из тумана, узлы мягко вспыхивают,
  купол-«лупа» слегка преломляет фон при hover/tap, хроматическая аберрация по краям.

ДЛЯ МОКАПА (Chrome): используй CSS backdrop-filter + SVG feTurbulence/feDisplacementMap
для настоящей рефракции, @supports-gate. layer-0 blur + saturate + brightness,
layer-1 tint, layer-2 lit bezel (выше), layer-3 контент поверх.
ДЛЯ ПРОДА: пометить, что ставится @samasante/liquid-glass <Glass optics={{...}}/>.

TOUCH-GATES: на (hover:none)/(pointer:coarse) — cursor spotlight/glow/squash скрыты,
blur лёгкий, content-visibility:visible. prefers-reduced-motion → instant-fade.

Формат: один HTML-файл (phone 344×744, Google Fonts, inline SVG, токены из темы).
Копирайт русский, тёплый, в духе P4. Состояния loading/error/empty — отрисуй одно.

Соседние экраны для согласованности: {перечислить}.
```

---

## 7. Рекомендация

- **Тема 5 `v2-5-glass-liquid`** = премиальная эволюция Темы 4 с **настоящей рефракцией**
  и lit-bezel, motion «дышащего тумана» + купол-лупа на матрице.
- **Мокап:** CSS + SVG `feDisplacementMap` (Chromium) — на скриншоте выглядит «настояще».
- **Прод:** `@samasante/liquid-glass` (единственный cross-browser, работает в iOS Safari).

## Источники (проиндексированы в KB)
- Apple: developer.apple.com/documentation/technologyoverviews/liquid-glass, adopting-liquid-glass
- webtricks.dev/blog/liquid-glass-css (CSS-рецепт)
- github.com/sohumsuthar/liquid-glass (4-layer CSS, npm `@sohumsuthar/liquid-glass`)
- github.com/samasante/liquid-glass (headless React lens, npm `@samasante/liquid-glass`)
