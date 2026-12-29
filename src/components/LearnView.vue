<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  initialTab: {
    type: String,
    default: 'lessons' // 'lessons' | 'openings' | 'endgames'
  }
})

const emit = defineEmits(['open-puzzles', 'open-analysis', 'open-online'])

const activeTab = ref(props.initialTab || 'lessons')
watch(
  () => props.initialTab,
  (val) => {
    if (val) activeTab.value = val
  }
)

const selectedItem = ref(null)
const currentStep = ref(0)

// Чіткі SVG-фігури (стиль cburnett / Lichess)
const getPieceImg = (piece) => {
  const color = piece === piece.toUpperCase() ? 'w' : 'b'
  const type = piece.toUpperCase()
  return `https://lichess1.org/assets/_Q6w6Y9/piece/cburnett/${color}${type}.svg`
}

// Парсер FEN-рядка у масив 8x8
const parseFen = (fen) => {
  const boardPart = (fen || '8/8/8/8/8/8/8/8').split(' ')[0]
  const rows = boardPart.split('/')
  const grid = []
  for (let r = 0; r < 8; r++) {
    const row = []
    const fenRow = rows[r] || ''
    for (const ch of fenRow) {
      if (/[1-8]/.test(ch)) {
        for (let i = 0; i < Number(ch); i++) row.push('')
      } else {
        row.push(ch)
      }
    }
    while (row.length < 8) row.push('')
    grid.push(row)
  }
  return grid
}

const activeBoard = computed(() => {
  if (!selectedItem.value) return []
  const step = selectedItem.value.steps?.[currentStep.value]
  return parseFen(step?.fen || selectedItem.value.fen)
})

const activeStepNote = computed(() => {
  if (!selectedItem.value) return ''
  const step = selectedItem.value.steps?.[currentStep.value]
  return step?.note || selectedItem.value.description
})

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

const openItem = (item) => {
  selectedItem.value = item
  currentStep.value = 0
}

const closeItem = () => {
  selectedItem.value = null
  currentStep.value = 0
}

const nextStep = () => {
  if (!selectedItem.value?.steps) return
  if (currentStep.value < selectedItem.value.steps.length - 1) currentStep.value++
}

const prevStep = () => {
  if (currentStep.value > 0) currentStep.value--
}

// === БАЗА УРОКІВ ===
const lessonsList = [
  {
    id: 'l-basics',
    level: 'Початківець',
    badge: 'Основи',
    title: '3 золоті правила дебюту',
    duration: '5 хв',
    description: 'Як правильно розпочинати кожну партію: контроль центру, розвиток фігур та безпека короля.',
    fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    steps: [
      {
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        note: '1. Займайте центр пішаком (e4 або d4). Центральні клітинки e4, d4, e5, d5 дають найбільшу свободу фігурам.'
      },
      {
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
        note: '2. Розвивайте легкі фігури (коні та слони). Не ходіть однією й тією ж фігурою двічі без потреби.'
      },
      {
        fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4',
        note: '3. Забезпечте безпеку короля — зробіть рокіровку якомога швидше та з’єднайте тури.'
      }
    ]
  },
  {
    id: 'l-fork',
    level: 'Базовий',
    badge: 'Тактика',
    title: 'Подвійний удар та вилка конем',
    duration: '7 хв',
    description: 'Одна з найпоширеніших тактик у шахах, що дозволяє виграти матеріал за один хід.',
    fen: 'r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
    steps: [
      {
        fen: 'r1bqk2r/pppp1ppp/2n2n2/4N3/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 5',
        note: 'Кінь — ідеальна фігура для вилки, оскільки він атакує до 8 клітинок і його не можна заблокувати.'
      },
      {
        fen: 'r1bqk2r/pppp1Npp/2n2n2/8/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 0 5',
        note: 'Хід Nxf7! створює вилку одразу на ферзя (d8) та туру (h8). Чорні не можуть врятувати обидві фігури.'
      }
    ]
  },
  {
    id: 'l-pin',
    level: 'Базовий',
    badge: 'Тактика',
    title: 'Зв’язка та рентген',
    duration: '6 хв',
    description: 'Як скувати фігури суперника та використати їхню нерухомість для вирішальної атаки.',
    fen: 'r1bqkb1r/ppp2ppp/2np1n2/4p1B1/2B1P3/2NP4/PPP2PPP/R2QK1NR b KQkq - 1 5',
    steps: [
      {
        fen: 'r1bqkb1r/ppp2ppp/2np1n2/4p1B1/2B1P3/2NP4/PPP2PPP/R2QK1NR b KQkq - 1 5',
        note: 'Слон на g5 зв’язує коня f6 із ферзем на d8. Кінь не може відійти без втрати ферзя.'
      },
      {
        fen: 'r1bqkb1r/ppp2ppp/2np1n2/3Np1B1/2B1P3/3P4/PPP2PPP/R2QK1NR b KQkq - 2 5',
        note: 'Посилюйте тиск на зв’язану фігуру іншими фігурами (наприклад, Nd5), поки вона не впаде.'
      }
    ]
  }
]

// === БАЗА ДЕБЮТІВ ===
const openingsList = [
  {
    id: 'o-italian',
    eco: 'C50',
    badge: 'Відкритий дебют',
    title: 'Італійська партія',
    moves: '1. e4 e5 2. Nf3 Nc6 3. Bc4',
    description: 'Класичний дебют із швидким розвитком і прицілом на слабкий пункт f7.',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
    steps: [
      {
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        note: '1. e4 e5 — боротьба за центр.'
      },
      {
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        note: '2. Nf3 Nc6 — розвиток конів із нападом і захистом пішака e5.'
      },
      {
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
        note: '3. Bc4 — слон виходить на активну діагональ a2-g8 і тисне на f7.'
      }
    ]
  },
  {
    id: 'o-sicilian',
    eco: 'B20',
    badge: 'Напіввідкритий дебют',
    title: 'Сицилійський захист',
    moves: '1. e4 c5',
    description: 'Найпопулярніша і найгостріша відповідь чорних на 1. e4, що веде до боротьби за перемогу.',
    fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    steps: [
      {
        fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        note: '1. e4 c5 — чорні асиметрично борються за центр (клітинку d4).'
      },
      {
        fen: 'rnbqkbnr/pp1ppppp/8/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3',
        note: '2. Nf3 d6 3. d4 — відкритий сицилійський варіант із динамічною грою для обох сторін.'
      }
    ]
  },
  {
    id: 'o-qg',
    eco: 'D06',
    badge: 'Закритий дебют',
    title: 'Ферзевий гамбіт',
    moves: '1. d4 d5 2. c4',
    description: 'Солідна стратегічна побудова, де білі пропонують пішака c4 за повний контроль над центром.',
    fen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2',
    steps: [
      {
        fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
        note: '1. d4 d5 — міцний центр.'
      },
      {
        fen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2',
        note: '2. c4 — білі атакують центрального пішака d5. Якщо чорні приймуть жертву (dxc4), білі легко відіграють пішака.'
      }
    ]
  }
]

// === БАЗА ЕНДШПІЛІВ ===
const endgamesList = [
  {
    id: 'e-opposition',
    difficulty: 'Базовий',
    badge: 'Пішаковий',
    title: 'Опозиція в пішаковому ендшпілі',
    description: 'Фундаментальний прийом, що дозволяє провести пішака в ферзі або врятувати нічию.',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    steps: [
      {
        fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
        note: 'Король попереду пішака на 6-й горизонталі (e6) — це виграна позиція незалежно від чийого ходу.'
      },
      {
        fen: '3k4/8/4K3/4P3/8/8/8/8 w - - 1 2',
        note: 'Тримайте опозицію навпроти короля суперника, щоб не пропустити його на поле перетворення.'
      }
    ]
  },
  {
    id: 'e-lucena',
    difficulty: 'Середній',
    badge: 'Туровий',
    title: 'Позиція Лусени (будівництво мосту)',
    description: 'Головний виграшний метод у туровому ендшпілі з прохідним пішаком на 7-й горизонталі.',
    fen: '3K4/3P1k2/8/8/8/8/1r6/4R3 w - - 0 1',
    steps: [
      {
        fen: '3K4/3P1k2/8/8/8/8/1r6/4R3 w - - 0 1',
        note: 'Відріжте короля суперника турою по вертикалі (Re1) і виведіть свого короля вперед.'
      },
      {
        fen: '3K4/3P1k2/8/8/4R3/8/1r6/8 w - - 1 2',
        note: 'Поставте туру на 4-ту горизонталь («міст»), щоб закритися від шахів чорної тури знизу.'
      }
    ]
  },
  {
    id: 'e-mate-q',
    difficulty: 'Початківець',
    badge: 'Матування',
    title: 'Мат ферзем і королем',
    description: 'Проста техніка відтіснення самотнього короля до краю дошки та постановки мату.',
    fen: '8/8/4k3/8/8/3Q4/4K3/8 w - - 0 1',
    steps: [
      {
        fen: '8/8/4k3/8/8/3Q4/4K3/8 w - - 0 1',
        note: 'Ферзь обмежує короля суперника «коробочкою», крок за кроком звужуючи простір. Головне — не допустити пат!'
      },
      {
        fen: '4k3/4Q3/4K3/8/8/8/8/8 b - - 0 1',
        note: 'Коли король на краю дошки, підведіть свого короля навпроти і поставте мат ферзем.'
      }
    ]
  }
]

const currentList = computed(() => {
  if (activeTab.value === 'openings') return openingsList
  if (activeTab.value === 'endgames') return endgamesList
  return lessonsList
})
</script>

<template>
  <div class="learn-page">
    <!-- Шапка -->
    <div class="learn-hero">
      <div>
        <span class="hero-tag">📘 Академія Chess.ua</span>
        <h1>Навчання шахам</h1>
        <p>
          Структуровані уроки, найсильніші дебюти та ключові ендшпілі з інтерактивною дошкою.
        </p>
      </div>
      <div class="hero-actions">
        <button type="button" class="btn-secondary" @click="emit('open-analysis')">
          🔍 Аналіз партій
        </button>
        <button type="button" class="btn-primary" @click="emit('open-puzzles', 'rated')">
          🧩 До задач
        </button>
      </div>
    </div>

    <!-- Вкладки: Уроки / Дебюти / Ендшпілі -->
    <div class="learn-tabs">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'lessons' }"
        @click="activeTab = 'lessons'; closeItem()"
      >
        📖 Уроки
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'openings' }"
        @click="activeTab = 'openings'; closeItem()"
      >
        ♔ Дебюти
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'endgames' }"
        @click="activeTab = 'endgames'; closeItem()"
      >
        ♖ Ендшпілі
      </button>
    </div>

    <!-- Детальний перегляд з дошкою -->
    <div v-if="selectedItem" class="lesson-viewer">
      <button type="button" class="btn-back" @click="closeItem">
        ← Назад до списку
      </button>

      <div class="viewer-grid">
        <!-- Ідеально квадратна дошка 8x8 з SVG-фігурами -->
        <div class="mini-board-wrap">
          <div class="mini-board">
            <template v-for="(row, rIdx) in activeBoard" :key="rIdx">
              <div
                v-for="(piece, cIdx) in row"
                :key="`${rIdx}-${cIdx}`"
                class="sq"
                :class="(rIdx + cIdx) % 2 === 0 ? 'light' : 'dark'"
              >
                <span v-if="cIdx === 0" class="coord-rank">{{ 8 - rIdx }}</span>
                <span v-if="rIdx === 7" class="coord-file">{{ files[cIdx] }}</span>
                <img
                  v-if="piece"
                  :src="getPieceImg(piece)"
                  :alt="piece"
                  class="piece-img"
                  draggable="false"
                />
              </div>
            </template>
          </div>
        </div>

        <!-- Пояснення та кроки -->
        <div class="viewer-info">
          <span class="card-badge">{{ selectedItem.badge }}</span>
          <h2>{{ selectedItem.title }}</h2>
          <p v-if="selectedItem.moves" class="moves-line">{{ selectedItem.moves }}</p>

          <div class="step-box">
            <div class="step-counter">
              Крок {{ currentStep + 1 }} з {{ selectedItem.steps?.length || 1 }}
            </div>
            <p>{{ activeStepNote }}</p>
          </div>

          <div class="step-nav">
            <button
              type="button"
              class="btn-secondary"
              :disabled="currentStep === 0"
              @click="prevStep"
            >
              ← Попередній
            </button>
            <button
              type="button"
              class="btn-primary"
              :disabled="currentStep >= (selectedItem.steps?.length || 1) - 1"
              @click="nextStep"
            >
              Наступний крок →
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Сітка карток -->
    <div v-else class="learn-grid">
      <article
        v-for="item in currentList"
        :key="item.id"
        class="learn-card"
        @click="openItem(item)"
      >
        <div class="card-top">
          <span class="card-badge">{{ item.badge }}</span>
          <span class="card-meta">
            {{ item.duration || item.eco || item.difficulty }}
          </span>
        </div>

        <h3>{{ item.title }}</h3>
        <div v-if="item.moves" class="moves-pill">{{ item.moves }}</div>
        <p>{{ item.description }}</p>

        <div class="card-footer">
          <span class="level-tag" v-if="item.level">{{ item.level }}</span>
          <span class="open-link">Відкрити →</span>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.learn-page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 18px 48px;
  color: #ffffff;
}

.learn-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  background: linear-gradient(135deg, #211f1c 0%, #2a2722 65%, #1d2918 100%);
  border: 1px solid #3c3a37;
  border-radius: 16px;
  padding: 24px 26px;
  margin-bottom: 18px;
}

.hero-tag {
  display: inline-block;
  font-size: 12px;
  font-weight: 800;
  color: #a3e635;
  background: rgba(129, 182, 76, 0.16);
  border: 1px solid rgba(129, 182, 76, 0.35);
  padding: 4px 10px;
  border-radius: 999px;
  margin-bottom: 8px;
}

.learn-hero h1 {
  margin: 0 0 6px;
  font-size: 26px;
  font-weight: 900;
}

.learn-hero p {
  margin: 0;
  color: #a8a29e;
  font-size: 14px;
}

.hero-actions {
  display: flex;
  gap: 10px;
}

.btn-primary {
  background: #81b64c;
  color: #1a1917;
  border: none;
  border-radius: 8px;
  padding: 10px 16px;
  font-weight: 900;
  font-size: 13.5px;
  cursor: pointer;
}

.btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-secondary {
  background: #312e2b;
  color: #ffffff;
  border: 1px solid #45423e;
  border-radius: 8px;
  padding: 10px 16px;
  font-weight: 700;
  font-size: 13.5px;
  cursor: pointer;
}

.btn-secondary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.learn-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.tab-btn {
  background: #211f1c;
  border: 1px solid #3c3a37;
  color: #cfcdc9;
  padding: 9px 18px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}

.tab-btn.active {
  background: #81b64c;
  border-color: #81b64c;
  color: #1a1917;
}

.learn-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.learn-card {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 14px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.learn-card:hover {
  transform: translateY(-3px);
  border-color: #81b64c;
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-badge {
  display: inline-block;
  background: rgba(129, 182, 76, 0.18);
  color: #a3e635;
  font-size: 11px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 5px;
}

.card-meta {
  font-size: 12px;
  font-weight: 700;
  color: #989795;
}

.learn-card h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
}

.moves-pill {
  background: #171614;
  border: 1px solid #312e2b;
  padding: 6px 10px;
  border-radius: 7px;
  font-family: monospace;
  font-size: 12.5px;
  color: #d9f99d;
}

.learn-card p {
  margin: 0;
  color: #a8a29e;
  font-size: 13.5px;
  line-height: 1.45;
  flex: 1;
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid #2e2b27;
}

.level-tag {
  font-size: 12px;
  color: #d6d3d1;
  font-weight: 700;
}

.open-link {
  font-size: 13px;
  font-weight: 800;
  color: #81b64c;
}

/* Перегляд уроку */
.lesson-viewer {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 14px;
  padding: 20px;
}

.btn-back {
  background: transparent;
  border: 1px solid #3c3a37;
  color: #d6d3d1;
  padding: 7px 12px;
  border-radius: 8px;
  font-weight: 700;
  cursor: pointer;
  margin-bottom: 16px;
}

.viewer-grid {
  display: grid;
  grid-template-columns: minmax(280px, 440px) 1fr;
  gap: 24px;
  align-items: start;
}

.mini-board-wrap {
  width: 100%;
  max-width: 440px;
}

.mini-board {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 8px;
  overflow: hidden;
  border: 3px solid #3c3a37;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
}

.sq {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
  overflow: hidden;
}

.sq.light {
  background: #eeeed2;
}

.sq.dark {
  background: #769656;
}

.piece-img {
  width: 84%;
  height: 84%;
  object-fit: contain;
  pointer-events: none;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35));
}

.coord-rank {
  position: absolute;
  top: 2px;
  left: 3px;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  opacity: 0.85;
}

.coord-file {
  position: absolute;
  bottom: 2px;
  right: 3px;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  opacity: 0.85;
}

.sq.light .coord-rank,
.sq.light .coord-file {
  color: #769656;
}

.sq.dark .coord-rank,
.sq.dark .coord-file {
  color: #eeeed2;
}

.viewer-info h2 {
  margin: 10px 0 8px;
  font-size: 24px;
  font-weight: 900;
}

.moves-line {
  font-family: monospace;
  color: #a3e635;
  margin: 0 0 14px;
}

.step-box {
  background: #171614;
  border: 1px solid #312e2b;
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 16px;
}

.step-counter {
  font-size: 11.5px;
  font-weight: 800;
  color: #81b64c;
  margin-bottom: 6px;
  text-transform: uppercase;
}

.step-box p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.55;
  color: #f3f4f6;
}

.step-nav {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

@media (max-width: 820px) {
  .viewer-grid {
    grid-template-columns: 1fr;
  }
  .mini-board-wrap {
    margin: 0 auto;
  }
}
</style>