<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { Chess } from 'chess.js'
import ChessBoardWidget from './ChessBoardWidget.vue'
import {
  playLearnCorrect,
  playLearnError,
  playLearnFanfare
} from '../utils/learnSounds.js'

const props = defineProps({
  initialTab: {
    type: String,
    default: 'lessons'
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

// === НАЛАШТУВАННЯ ДОШКИ З ГРИ З БОТАМИ ===
const defaultSettings = {
  pieceStyle: 'neo',
  boardTheme: 'green',
  showCoordinates: 'inside',
  pieceNotation: 'figurine',
  moveMethod: 'both',
  highlightLastMove: true,
  soundEnabled: true,
  showLegalMoves: true
}
const savedRaw = localStorage.getItem('chess_ua_board_settings_v2')
const settings = reactive({
  ...defaultSettings,
  ...(savedRaw ? JSON.parse(savedRaw) : {})
})

// Перемикач показу можливих ходів у навчанні (увімкнено за замовчуванням)
const showLegalMovesLearn = ref(true)

const BOARD_THEMES = {
  green: { light: '#ebecd0', dark: '#739552' },
  icy: { light: '#dae9f4', dark: '#7395b5' },
  wood: { light: '#e8cfa6', dark: '#a66d4f' },
  blue: { light: '#dee3e6', dark: '#4b7399' },
  purple: { light: '#e2d9f3', dark: '#7b61a8' }
}
const activeBoardTheme = computed(() => BOARD_THEMES[settings.boardTheme] || BOARD_THEMES.green)

// === ЗБЕРЕЖЕННЯ ПРОГРЕСУ ===
const STORAGE_KEY = 'chess_ua_learn_pieces_v1'
const loadProgress = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}
const progressMap = ref(loadProgress())
const saveProgress = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressMap.value))
  } catch {}
}

// === ЕТАП 1: ШАХОВІ ФІГУРИ (1–6) ===
const PIECES_STAGES = [
  {
    id: 'rook',
    group: 'pieces',
    mode: 'stars',
    number: 1,
    name: 'Тура',
    subtitle: 'Рухається прямими лініями',
    icon: 'wR',
    levels: [
      {
        fen: '8/8/8/8/8/8/8/4R3',
        stars: ['e7'],
        text: 'Перетягніть або натисніть на туру й доведіть її до зірки!'
      },
      {
        fen: '8/8/8/8/3R4/8/8/8',
        stars: ['d6', 'g4', 'b4', 'g1'],
        text: 'Чим менше ходів ви зробите, тим більше очок ви отримаєте!'
      },
      {
        fen: '8/8/8/8/8/8/8/R6R',
        stars: ['a7', 'a5', 'h7', 'h5', 'd7', 'd5'],
        text: 'Використовуйте дві тури, аби прискорити процес!'
      },
      {
        fen: '8/8/8/8/6R1/8/8/R7',
        stars: ['a5', 'c7', 'c4', 'e6', 'e2', 'g7'],
        text: 'Використовуйте дві тури, аби прискорити процес!'
      }
    ]
  },
  {
    id: 'bishop',
    group: 'pieces',
    mode: 'stars',
    number: 2,
    name: 'Слон',
    subtitle: 'Переміщається діагоналями',
    icon: 'wB',
    levels: [
      {
        fen: '8/8/8/8/8/8/1B6/8',
        stars: ['d4', 'c5', 'a7', 'f2', 'g1'],
        text: 'Чим менше ходів ви зробите, тим більше очок ви отримаєте!'
      },
      {
        fen: '8/8/8/8/8/4B3/8/8',
        stars: ['b6', 'e3', 'h6', 'a1', 'c1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/2B5/8',
        stars: ['b3', 'd3', 'c4', 'b1', 'e1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/3B4/8/2B5',
        stars: ['c5', 'e5', 'e3', 'c3', 'f6', 'g7', 'b2', 'd2'],
        text: 'Поля білого кольору контролює один слон, поля чорного кольору — інший. Вам потрібні обидва!'
      }
    ]
  },
  {
    id: 'queen',
    group: 'pieces',
    mode: 'stars',
    number: 3,
    name: 'Ферзь',
    subtitle: 'Ферзь = тура + слон',
    icon: 'wQ',
    levels: [
      {
        fen: '8/8/8/8/8/8/4Q3/8',
        stars: ['a6', 'e6', 'h6', 'e1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/8/3Q4',
        stars: ['a4', 'd7', 'h4', 'e1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/8/7Q',
        stars: ['a1', 'a8', 'h8', 'd5', 'b3'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/8/3Q4',
        stars: ['g7', 'h7', 'h4', 'b5', 'c2', 'g2'],
        text: 'Зберіть усі зірки!'
      }
    ]
  },
  {
    id: 'king',
    group: 'pieces',
    mode: 'stars',
    number: 4,
    name: 'Король',
    subtitle: 'Найважливіша фігура',
    icon: 'wK',
    levels: [
      {
        fen: '8/8/8/8/4K3/8/8/8',
        stars: ['e5'],
        text: 'Король ходить на одну клітинку в будь-якому напрямку!'
      },
      {
        fen: '8/8/8/8/8/8/1K6/8',
        stars: ['c3'],
        text: 'Дійдіть королем до зірки!'
      },
      {
        fen: '8/8/8/8/3K4/8/8/8',
        stars: ['e4', 'f5', 'g5', 'g4', 'f3', 'e3'],
        text: 'Зберіть усі зірки! Не поспішайте.'
      }
    ]
  },
  {
    id: 'knight',
    group: 'pieces',
    mode: 'stars',
    number: 5,
    name: 'Кінь',
    subtitle: 'Він ходить літерою «Г»',
    icon: 'wN',
    levels: [
      {
        fen: '8/8/8/8/8/8/8/1N6',
        stars: ['c3', 'd5', 'f4', 'e2', 'g3'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/3N4/8/8/8',
        stars: ['e6', 'c6', 'b5', 'b3', 'c2', 'e2', 'f3', 'f5'],
        text: 'Кінь може стрибати через перешкоди! Виберіться та зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/4N3/8/8/8',
        stars: ['f6', 'g4', 'f2', 'd2', 'c4', 'd6', 'g7'],
        text: 'Зберіть усі зірки!'
      }
    ]
  },
  {
    id: 'pawn',
    group: 'pieces',
    mode: 'stars',
    number: 6,
    name: 'Пішак',
    subtitle: 'Ходить лише вперед',
    icon: 'wP',
    levels: [
      {
        fen: '8/8/8/8/8/8/4P3/8',
        stars: ['e8'],
        text: 'Пішаки ходять лише на одне поле вперед. Але досягнувши кінця дошки, вони перетворюються на сильну фігуру!'
      },
      {
        fen: '8/8/8/8/8/8/3P4/8',
        stars: ['d8', 'c6', 'b4', 'e5', 'f7'],
        text: 'У більшості випадків краще перетворити на ферзя. Але іноді перетворення в коня може бути кориснішим!'
      },
      {
        fen: '8/8/8/8/8/2p5/1P6/8',
        stars: ['c3', 'b4'],
        text: 'Пішаки рухаються вперед, але б’ють по діагоналі!'
      },
      {
        fen: '8/8/8/8/8/8/PPP3P1/8',
        stars: ['a5', 'b5', 'c5', 'g4'],
        text: 'Використовуйте всіх пішаків! Необов’язково перетворюватись.'
      },
      {
        fen: '8/8/8/8/8/8/2PPP3/8',
        stars: ['c5', 'd5', 'e5', 'e6'],
        text: 'Пішак на першому ходу може ходити на два поля вперед! Зберіть усі зірки!'
      }
    ]
  }
]

// === ЕТАП 2: ОСНОВИ (7–12) ===
const BASICS_STAGES = [
  {
    id: 'capture',
    group: 'basics',
    mode: 'capture',
    number: 7,
    name: 'Взяття',
    subtitle: 'З’їжте фігури противника',
    icon: 'wR',
    levels: [
      {
        fen: '8/8/5R2/8/5p2/8/8/8 w - - 0 1',
        text: 'З’їжте чорні фігури та не втратьте своїх!'
      },
      {
        fen: '5r2/1r6/5p2/8/3B4/8/8/8 w - - 0 1',
        text: 'З’їжте чорні фігури та не втратьте своїх!'
      },
      {
        fen: '5b2/6p1/5p2/3n4/8/6Q1/8/8 w - - 0 1',
        text: 'З’їжте чорні фігури та не втратьте своїх!'
      },
      {
        fen: '4b3/2p5/5q2/8/3p4/5N2/8/8 w - - 0 1',
        text: 'З’їжте чорні фігури та не втратьте своїх!'
      },
      {
        fen: '8/8/2p5/8/3N4/3p4/8/8 w - - 0 1',
        text: 'Останній рівень взяття — заберіть усі чорні фігури!'
      }
    ]
  },
  {
    id: 'protection',
    group: 'basics',
    mode: 'protection',
    number: 8,
    name: 'Захист',
    subtitle: 'Захищайте ваші фігури',
    icon: 'wK',
    levels: [
      {
        fen: '8/8/8/4b3/8/8/2P5/R2K4 w - - 0 1',
        text: 'Відведіть туру або захистіть її від загрози!'
      },
      {
        fen: 'N2q4/8/8/8/8/8/8/6R1 w - - 0 1',
        text: 'Захистіть вашу фігуру від нападу ферзя!'
      },
      {
        fen: '8/8/1Bq5/8/2P5/8/8/8 w - - 0 1',
        text: 'Захистіть слона або пішака!'
      }
    ]
  },
  {
    id: 'combat',
    group: 'basics',
    mode: 'capture',
    number: 9,
    name: 'Битва',
    subtitle: 'Застосуйте все разом',
    icon: 'wQ',
    levels: [
      {
        fen: 'r3k3/8/8/8/8/8/8/3RK3 w - - 0 1',
        text: 'Використовуйте взяття та захист, щоб перемогти!'
      }
    ]
  },
  {
    id: 'check',
    group: 'basics',
    mode: 'check',
    number: 10,
    name: 'Шах',
    subtitle: 'Атака на короля',
    icon: 'wR',
    levels: [
      {
        fen: '4k3/8/2b5/8/8/8/8/4R3 w - - 0 1',
        text: 'Нападіть на короля суперника за один хід!'
      },
      {
        fen: '8/8/8/3k4/8/8/8/4Q3 w - - 0 1',
        text: 'Зробіть шах королю суперника!'
      },
      {
        fen: '3qk3/8/3p4/8/8/8/3B4/6r1 w - - 0 1',
        text: 'Нападіть на короля суперника за один хід!'
      },
      {
        fen: '8/2n2q2/8/4k3/8/2N1P3/3P2B1/8 w - - 0 1',
        text: 'Знайдіть хід, що оголошує шах!'
      },
      {
        fen: '6n1/1Nb1k3/2p5/8/8/8/8/8 w - - 0 1',
        text: 'Нападіть на короля суперника за один хід!'
      },
      {
        fen: '4k3/8/3n4/4N3/8/2R5/4Q3/8 w - - 0 1',
        text: 'Зробіть шах королю суперника!'
      },
      {
        fen: '4k3/8/8/8/8/8/8/4R2K w - - 0 1',
        text: 'Останнє завдання етапу — поставте шах!'
      }
    ]
  },
  {
    id: 'out-of-check',
    group: 'basics',
    mode: 'escape',
    number: 11,
    name: 'Відхід з-під шаха',
    subtitle: 'Врятуйте короля',
    icon: 'wK',
    levels: [
      {
        fen: '2n5/5b2/8/2K5/8/8/2q5/8 w - - 0 1',
        text: 'Вам слід захистити короля! Відійдіть або перекрийте шах.'
      },
      {
        fen: '8/8/8/8/8/8/6r1/7K w - - 0 1',
        text: 'Король не може врятуватися — знайдіть інший спосіб!'
      },
      {
        fen: '8/8/8/3b4/8/4N3/Kbn5/2R5 w - - 0 1',
        text: 'Захистіть короля — відступіть або заберіть атакуючу фігуру.'
      },
      {
        fen: '3q4/8/8/8/8/8/4nb2/2QKBn1r w - - 0 1',
        text: 'Вам слід захистити короля!'
      },
      {
        fen: '8/8/8/2q5/8/5n2/2NK3r/3R4 w - - 0 1',
        text: 'Виведіть короля з-під шаха або захистіть його!'
      },
      {
        fen: '8/8/8/8/8/4N3/q4P2/2K1P3 w - - 0 1',
        text: 'Урятуйте короля!'
      },
      {
        fen: '8/8/8/8/8/8/4r3/3K4 w - - 0 1',
        text: 'Останній рівень — відійдіть з-під шаха!'
      }
    ]
  },
  {
    id: 'mate-in-one',
    group: 'basics',
    mode: 'mate',
    number: 12,
    name: 'Мат в один хід',
    subtitle: 'Перемога за 1 хід',
    icon: 'wQ',
    levels: [
      {
        fen: '6rk/8/5N1P/8/8/8/8/8 w - - 0 1',
        text: 'Атакуйте короля суперника так, щоб його не можна було захистити!'
      },
      {
        fen: '2r1k3/8/8/8/8/8/8/1Q4K1 w - - 0 1',
        text: 'Поставте мат в один хід!'
      },
      {
        fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1',
        text: 'Знайдіть мат в один хід!'
      },
      {
        fen: '2rb4/2k5/8/5N2/1Q6/8/8/8 w - - 0 1',
        text: 'Поставте мат в один хід!'
      },
      {
        fen: '3rkb2/2B5/2P2p2/4N3/8/B7/8/3R4 w - - 0 1',
        text: 'Атакуйте короля суперника таким чином, щоб він не мав виходу!'
      },
      {
        fen: 'b1kN4/n7/8/8/6B1/5b2/8/1RR5 w - - 0 1',
        text: 'Поставте мат в один хід!'
      },
      {
        fen: '2rb4/8/4b3/2N1Q3/5k2/4q3/8/4B3 w - - 0 1',
        text: 'Фінальна задача — мат в один хід!'
      }
    ]
  }
]

const ALL_STAGES = [...PIECES_STAGES, ...BASICS_STAGES]

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const PRAISES = ['Чудово!', 'Так, так, так!', 'Прекрасно!', 'Добре!', 'Успіх.', 'Ви молодці!']

const boardWidgetRef = ref(null)
const activeStageId = ref('rook')
const activeLevelIdx = ref(0)
const boardMap = ref({})
const stars = ref(new Set())
const lastMove = ref(null)
const movesCount = ref(0)
const levelFeedback = ref('')
const isLevelFailed = ref(false)
const stageCompletedModal = ref(false)
const pendingPromotion = ref(null)

const activeStage = computed(() =>
  ALL_STAGES.find((s) => s.id === activeStageId.value) || ALL_STAGES[0]
)
const activeLevel = computed(() =>
  activeStage.value.levels[activeLevelIdx.value] || activeStage.value.levels[0]
)

const isChessJsMode = computed(() =>
  ['check', 'escape', 'mate'].includes(activeStage.value.mode)
)

const getPieceImg = (code) =>
  `https://lichess1.org/assets/_Q6w6Y9/piece/cburnett/${code}.svg`

const parseFenToMap = (fen) => {
  const map = {}
  const rows = fen.split(' ')[0].split('/')
  for (let rIdx = 0; rIdx < 8; rIdx++) {
    let f = 0
    const rank = 8 - rIdx
    for (const ch of rows[rIdx] || '') {
      if (/[1-8]/.test(ch)) {
        f += Number(ch)
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b'
        map[`${FILES[f]}${rank}`] = `${color}${ch.toUpperCase()}`
        f++
      }
    }
  }
  return map
}

const mapToFen = (map) => {
  const rows = []
  for (let r = 8; r >= 1; r--) {
    let empty = 0
    let rowStr = ''
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${r}`
      const code = map[sq]
      if (!code) {
        empty++
      } else {
        if (empty > 0) {
          rowStr += empty
          empty = 0
        }
        const ch = code[1]
        rowStr += code[0] === 'w' ? ch.toUpperCase() : ch.toLowerCase()
      }
    }
    if (empty > 0) rowStr += empty
    rows.push(rowStr)
  }
  return `${rows.join('/')} w - - 0 1`
}

const currentFen = computed(() => mapToFen(boardMap.value))

const loadLevel = (stageId, levelIdx) => {
  activeStageId.value = stageId
  activeLevelIdx.value = levelIdx
  stageCompletedModal.value = false
  pendingPromotion.value = null
  levelFeedback.value = ''
  isLevelFailed.value = false
  lastMove.value = null
  movesCount.value = 0

  const stage = ALL_STAGES.find((s) => s.id === stageId)
  const lvl = stage.levels[levelIdx]
  boardMap.value = parseFenToMap(lvl.fen)
  stars.value = new Set(lvl.stars || [])
}

loadLevel('rook', 0)

const sqToCoords = (sq) => ({ f: FILES.indexOf(sq[0]), r: Number(sq[1]) - 1 })

const isLegalLearnMove = (from, to) => {
  const piece = boardMap.value[from]
  if (!piece || !piece.startsWith('w') || from === to) return false
  const target = boardMap.value[to]
  if (target && target.startsWith('w')) return false

  const type = piece[1]
  const a = sqToCoords(from)
  const b = sqToCoords(to)
  const df = b.f - a.f
  const dr = b.r - a.r
  const adf = Math.abs(df)
  const adr = Math.abs(dr)

  const isPathClear = () => {
    const sf = df === 0 ? 0 : df > 0 ? 1 : -1
    const sr = dr === 0 ? 0 : dr > 0 ? 1 : -1
    let cf = a.f + sf
    let cr = a.r + sr
    while (cf !== b.f || cr !== b.r) {
      if (boardMap.value[`${FILES[cf]}${cr + 1}`]) return false
      cf += sf
      cr += sr
    }
    return true
  }

  if (type === 'R') return (df === 0 || dr === 0) && isPathClear()
  if (type === 'B') return adf === adr && isPathClear()
  if (type === 'Q') return (df === 0 || dr === 0 || adf === adr) && isPathClear()
  if (type === 'K') return adf <= 1 && adr <= 1
  if (type === 'N') return (adf === 1 && adr === 2) || (adf === 2 && adr === 1)
  if (type === 'P') {
    if (df === 0 && dr === 1 && !target) return true
    if (df === 0 && dr === 2 && a.r === 1 && !target && !boardMap.value[`${FILES[a.f]}3`]) return true
    if (adf === 1 && dr === 1 && (target?.startsWith('b') || stars.value.has(to))) return true
    return false
  }
  return false
}

const getLegalTargetsFor = (fromSq) => {
  const targets = []
  for (let r = 1; r <= 8; r++) {
    for (let f = 0; f < 8; f++) {
      const to = `${FILES[f]}${r}`
      if (isLegalLearnMove(fromSq, to)) targets.push(to)
    }
  }
  return targets
}

const countBlackPieces = (map) =>
  Object.values(map).filter((code) => code.startsWith('b')).length

const completeLevelSuccess = () => {
  levelFeedback.value = PRAISES[activeLevelIdx.value % PRAISES.length]
  playLearnCorrect()

  const prevDone = progressMap.value[activeStage.value.id] || 0
  if (activeLevelIdx.value + 1 > prevDone) {
    progressMap.value = {
      ...progressMap.value,
      [activeStage.value.id]: activeLevelIdx.value + 1
    }
    saveProgress()
  }

  setTimeout(() => {
    if (activeLevelIdx.value + 1 < activeStage.value.levels.length) {
      loadLevel(activeStage.value.id, activeLevelIdx.value + 1)
    } else {
      playLearnFanfare()
      stageCompletedModal.value = true
    }
  }, 650)
}

const handleBasicsMove = ({ from, to, promotion }) => {
  if (stageCompletedModal.value || isLevelFailed.value) return
  try {
    const ch = new Chess(currentFen.value)
    const move = ch.move({ from, to, promotion: promotion || 'q' })
    if (!move) return

    const mode = activeStage.value.mode
    let isCorrect = false

    if (mode === 'check') isCorrect = ch.inCheck()
    else if (mode === 'escape') isCorrect = !ch.inCheck()
    else if (mode === 'mate') isCorrect = ch.isCheckmate()

    lastMove.value = { from, to }
    movesCount.value++
    boardMap.value = parseFenToMap(ch.fen())

    if (isCorrect) {
      completeLevelSuccess()
    } else {
      isLevelFailed.value = true
      playLearnError()
    }
  } catch {
    isLevelFailed.value = true
    playLearnError()
  }
}

const handleBoardMove = ({ from, to, promotion }) => {
  if (stageCompletedModal.value || pendingPromotion.value || isLevelFailed.value) return

  if (isChessJsMode.value) {
    handleBasicsMove({ from, to, promotion })
    return
  }

  if (!isLegalLearnMove(from, to)) return

  const movingPiece = boardMap.value[from]
  const rank = Number(to[1])

  if (movingPiece === 'wP' && rank === 8 && !promotion) {
    pendingPromotion.value = { from, to }
    return
  }

  executeMove(
    from,
    to,
    movingPiece === 'wP' && rank === 8 ? `w${(promotion || 'q').toUpperCase()}` : movingPiece
  )
}

const executeMove = (from, to, finalPiece) => {
  const nextBoard = { ...boardMap.value }
  const wasCapture = Boolean(nextBoard[to])
  delete nextBoard[from]
  nextBoard[to] = finalPiece
  boardMap.value = nextBoard

  lastMove.value = { from, to }
  movesCount.value++

  if (stars.value.has(to)) {
    const nextStars = new Set(stars.value)
    nextStars.delete(to)
    stars.value = nextStars
  }

  boardWidgetRef.value?.playSoundFile(wasCapture ? 'capture.mp3' : 'move.mp3')

  const mode = activeStage.value.mode
  if (mode === 'stars' && stars.value.size === 0) {
    completeLevelSuccess()
  } else if (mode === 'capture' && countBlackPieces(nextBoard) === 0) {
    completeLevelSuccess()
  } else if (mode === 'protection') {
    completeLevelSuccess()
  }
}

const retryCurrentLevel = () => {
  isLevelFailed.value = false
  loadLevel(activeStage.value.id, activeLevelIdx.value)
}

const confirmPromotion = (type) => {
  if (!pendingPromotion.value) return
  const { from, to } = pendingPromotion.value
  pendingPromotion.value = null
  executeMove(from, to, `w${type}`)
}

const goNextStage = () => {
  const idx = ALL_STAGES.findIndex((s) => s.id === activeStageId.value)
  const next = ALL_STAGES[(idx + 1) % ALL_STAGES.length]
  loadLevel(next.id, 0)
}

const getStageStarsCount = (stageId) => {
  const stage = ALL_STAGES.find((s) => s.id === stageId)
  if (!stage) return 0
  const done = progressMap.value[stageId] || 0
  if (done >= stage.levels.length) return 3
  if (done >= Math.ceil(stage.levels.length * 0.6)) return 2
  if (done > 0) return 1
  return 0
}

const starOverlayStyle = (sq) => {
  const { f, r } = sqToCoords(sq)
  return {
    left: `${f * 12.5}%`,
    top: `${(7 - r) * 12.5}%`
  }
}
</script>

<template>
  <div class="learn-wrap">
    <!-- ЛІВИЙ СПИСОК ЕТАПІВ -->
    <aside class="stages-sidebar">
      <div class="stages-head">
        <span>♟️</span>
        <span>Шахові фігури</span>
      </div>

      <button
        v-for="stage in PIECES_STAGES"
        :key="stage.id"
        type="button"
        class="stage-row"
        :class="{ active: activeStageId === stage.id }"
        @click="loadLevel(stage.id, 0)"
      >
        <img :src="getPieceImg(stage.icon)" :alt="stage.name" class="stage-mini-icon" />
        <span class="stage-name">{{ stage.name }}</span>
        <span class="stage-stars">
          <span
            v-for="n in 3"
            :key="n"
            :class="n <= getStageStarsCount(stage.id) ? 'star-on' : 'star-off'"
          >
            ★
          </span>
        </span>
      </button>

      <div class="stages-head basics-head">
        <span>🎯</span>
        <span>Основи</span>
      </div>

      <button
        v-for="stage in BASICS_STAGES"
        :key="stage.id"
        type="button"
        class="stage-row"
        :class="{ active: activeStageId === stage.id }"
        @click="loadLevel(stage.id, 0)"
      >
        <img :src="getPieceImg(stage.icon)" :alt="stage.name" class="stage-mini-icon" />
        <span class="stage-name">{{ stage.name }}</span>
        <span class="stage-stars">
          <span
            v-for="n in 3"
            :key="n"
            :class="n <= getStageStarsCount(stage.id) ? 'star-on' : 'star-off'"
          >
            ★
          </span>
        </span>
      </button>

      <div class="other-groups">
        <button type="button" class="other-btn" @click="emit('open-puzzles', 'rated')">
          🧩 Задачі
        </button>
        <button type="button" class="other-btn" @click="emit('open-analysis')">
          🔍 Аналіз партій
        </button>
      </div>
    </aside>

    <!-- ЦЕНТР: РІДНИЙ CHESSBOARDWIDGET -->
    <main class="board-stage">
      <div class="board-wrapper">
        <ChessBoardWidget
          ref="boardWidgetRef"
          :fen="currentFen"
          orientation="w"
          :free-mode="!isChessJsMode"
          :custom-legal-moves="getLegalTargetsFor"
          :interactive="!stageCompletedModal && !pendingPromotion && !isLevelFailed"
          allowed-color="w"
          :last-move="lastMove ? [lastMove.from, lastMove.to] : []"
          :sound-enabled="settings.soundEnabled"
          :light-color="activeBoardTheme.light"
          :dark-color="activeBoardTheme.dark"
          :piece-style="settings.pieceStyle"
          :show-coordinates="settings.showCoordinates"
          :move-method="settings.moveMethod"
          :highlight-last-move="settings.highlightLastMove"
          :show-legal-moves="showLegalMovesLearn"
          @move="handleBoardMove"
        />

        <!-- Прозорий оверлей зірок -->
        <div v-if="stars.size > 0" class="stars-overlay">
          <div
            v-for="sq in Array.from(stars)"
            :key="sq"
            class="star-cell"
            :style="starOverlayStyle(sq)"
          >
            <span class="star-emoji">⭐</span>
          </div>
        </div>

        <!-- Модальне вікно «Перетворення пішака» -->
        <div v-if="pendingPromotion" class="promo-overlay">
          <div class="promo-card">
            <h3>Перетворення пішака</h3>
            <p>Оберіть фігуру, яку захочете!</p>
            <div class="promo-choices">
              <button
                v-for="opt in ['Q', 'N', 'R', 'B']"
                :key="opt"
                type="button"
                class="promo-btn"
                @click="confirmPromotion(opt)"
              >
                <img :src="getPieceImg('w' + opt)" :alt="opt" />
              </button>
            </div>
          </div>
        </div>

        <!-- Модальне вікно «Етап завершено» -->
        <div v-if="stageCompletedModal" class="promo-overlay">
          <div class="complete-card">
            <div class="big-stars">★★★</div>
            <h3>Етап {{ activeStage.number }} завершено</h3>
            <p>Вітаємо, ви пройшли етап «{{ activeStage.name }}»!</p>
            <div class="complete-actions">
              <button type="button" class="btn-primary" @click="goNextStage">
                ДАЛІ ЙТИ →
              </button>
              <button
                type="button"
                class="btn-secondary"
                @click="loadLevel(activeStage.id, 0)"
              >
                ↺ ПРОЙТИ ЩЕ РАЗ
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- ПРАВА ПАНЕЛЬ -->
    <aside class="info-panel">
      <div class="piece-header">
        <img :src="getPieceImg(activeStage.icon)" :alt="activeStage.name" class="piece-big-ico" />
        <div>
          <h2>{{ activeStage.name }}</h2>
          <span>{{ activeStage.subtitle }}</span>
        </div>
      </div>

      <div v-if="levelFeedback" class="praise-banner">
        <strong>{{ levelFeedback }}</strong>
        <div class="praise-stars">★★★</div>
      </div>

      <div v-else-if="isLevelFailed" class="fail-banner">
        <strong>Задачу не вирішено!</strong>
        <button type="button" class="btn-retry" @click="retryCurrentLevel">
          ЩЕ РАЗ
        </button>
      </div>

      <div v-else class="instruction-box">
        <p>{{ activeLevel.text }}</p>
      </div>

      <div class="levels-progress">
        <button
          v-for="(lvl, idx) in activeStage.levels"
          :key="idx"
          type="button"
          class="lvl-pill"
          :class="{
            current: idx === activeLevelIdx,
            done: idx < (progressMap[activeStage.id] || 0)
          }"
          @click="loadLevel(activeStage.id, idx)"
        >
          {{ idx < (progressMap[activeStage.id] || 0) ? '★' : idx + 1 }}
        </button>
      </div>

      <div class="stats-row">
        <span>Рівень: <strong>{{ activeLevelIdx + 1 }} / {{ activeStage.levels.length }}</strong></span>
        <span>Ходів: <strong>{{ movesCount }}</strong></span>
      </div>

      <button
        type="button"
        class="btn-toggle-moves"
        :class="{ active: showLegalMovesLearn }"
        @click="showLegalMovesLearn = !showLegalMovesLearn"
      >
        <span>{{ showLegalMovesLearn ? '🟢' : '⚪' }} Показувати можливі ходи</span>
        <strong>{{ showLegalMovesLearn ? 'УВІМК' : 'ВИМК' }}</strong>
      </button>

      <button type="button" class="btn-reset" @click="loadLevel(activeStage.id, activeLevelIdx)">
        ↺ Скинути рівень
      </button>
    </aside>
  </div>
</template>

<style scoped>
.learn-wrap {
  display: grid;
  grid-template-columns: 240px minmax(300px, 560px) 270px;
  gap: 20px;
  justify-content: center;
  align-items: start;
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 16px 40px;
  color: #ffffff;
}

.stages-sidebar {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 12px;
  overflow: hidden;
}

.stages-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  font-size: 13.5px;
  font-weight: 800;
  color: #d6d3d1;
  background: #191815;
  border-bottom: 1px solid #2e2b27;
}

.basics-head {
  border-top: 1px solid #2e2b27;
}

.stage-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: transparent;
  border: none;
  border-bottom: 1px solid #2a2824;
  color: #d6d3d1;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}

.stage-row:hover {
  background: #2a2824;
}

.stage-row.active {
  background: rgba(129, 182, 76, 0.18);
  color: #ffffff;
  border-left: 3px solid #81b64c;
}

.stage-mini-icon {
  width: 22px;
  height: 22px;
  object-fit: contain;
}

.stage-name {
  flex: 1;
}

.stage-stars {
  font-size: 11.5px;
  letter-spacing: 1px;
}

.star-on {
  color: #f59e0b;
}

.star-off {
  color: #4b4844;
}

.other-groups {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.other-btn {
  width: 100%;
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #d6d3d1;
  border-radius: 7px;
  padding: 8px 10px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}

.board-stage {
  width: 100%;
}

.board-wrapper {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
}

.stars-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 6;
}

.star-cell {
  position: absolute;
  width: 12.5%;
  height: 12.5%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.star-emoji {
  font-size: clamp(20px, 3.6vw, 34px);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));
  animation: pulseStar 1.4s ease-in-out infinite;
}

@keyframes pulseStar {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.12); }
}

.promo-overlay {
  position: absolute;
  inset: 0;
  background: rgba(17, 17, 16, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  padding: 16px;
}

.promo-card,
.complete-card {
  background: #24221f;
  border: 1px solid #413d38;
  border-radius: 14px;
  padding: 22px 24px;
  text-align: center;
  max-width: 340px;
  width: 100%;
  animation: popIn 0.22s ease-out;
}

.promo-card h3,
.complete-card h3 {
  margin: 0 0 6px;
  font-size: 20px;
  font-weight: 900;
}

.promo-card p,
.complete-card p {
  margin: 0 0 16px;
  font-size: 13.5px;
  color: #a8a29e;
}

.promo-choices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.promo-btn {
  background: #312e2b;
  border: 2px solid #45423e;
  border-radius: 10px;
  padding: 8px;
  cursor: pointer;
}

.promo-btn:hover {
  border-color: #81b64c;
  background: #3b3733;
}

.promo-btn img {
  width: 100%;
  height: auto;
}

.big-stars {
  font-size: 38px;
  color: #f59e0b;
  letter-spacing: 6px;
  margin-bottom: 6px;
}

.complete-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-primary {
  background: #3b82f6;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 10px 14px;
  font-weight: 900;
  cursor: pointer;
}

.btn-secondary {
  background: #312e2b;
  color: #ffffff;
  border: 1px solid #45423e;
  border-radius: 8px;
  padding: 9px 14px;
  font-weight: 700;
  cursor: pointer;
}

.info-panel {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 12px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.piece-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #2e2b27;
}

.piece-big-ico {
  width: 48px;
  height: 48px;
  background: #2d2a26;
  border-radius: 10px;
  padding: 4px;
}

.piece-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
}

.piece-header span {
  font-size: 12.5px;
  color: #989795;
}

.praise-banner {
  background: #629924;
  border-radius: 10px;
  padding: 14px;
  text-align: center;
  font-size: 20px;
  animation: popIn 0.22s ease-out;
}

.praise-stars {
  color: #fde047;
  font-size: 22px;
  letter-spacing: 4px;
  margin-top: 4px;
}

.fail-banner {
  background: #dc5b42;
  border-radius: 10px;
  padding: 14px;
  text-align: center;
  color: #ffffff;
  animation: popIn 0.2s ease-out;
}

.fail-banner strong {
  display: block;
  font-size: 16px;
  margin-bottom: 10px;
}

.btn-retry {
  background: #ffffff;
  color: #c2410c;
  border: none;
  border-radius: 7px;
  padding: 7px 18px;
  font-weight: 900;
  cursor: pointer;
}

@keyframes popIn {
  from { transform: scale(0.92); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}

.instruction-box {
  background: #171614;
  border: 1px solid #2e2b27;
  border-radius: 10px;
  padding: 14px;
}

.instruction-box p {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #e5e7eb;
}

.levels-progress {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.lvl-pill {
  flex: 1;
  min-width: 34px;
  height: 32px;
  border-radius: 6px;
  border: 1px solid #3c3a37;
  background: #2b2926;
  color: #989795;
  font-weight: 800;
  cursor: pointer;
}

.lvl-pill.current {
  border-color: #3b82f6;
  background: #3b82f6;
  color: #ffffff;
}

.lvl-pill.done {
  border-color: #81b64c;
  background: rgba(129, 182, 76, 0.25);
  color: #fde047;
}

.stats-row {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: #989795;
}

.stats-row strong {
  color: #ffffff;
}

.btn-toggle-moves {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #2b2926;
  border: 1px solid #413d38;
  color: #d6d3d1;
  border-radius: 8px;
  padding: 9px 12px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-toggle-moves.active {
  background: rgba(129, 182, 76, 0.18);
  border-color: #81b64c;
  color: #ffffff;
}

.btn-toggle-moves strong {
  font-size: 11px;
  color: #a3e635;
}

.btn-toggle-moves:not(.active) strong {
  color: #989795;
}

.btn-reset {
  width: 100%;
  background: #2b2926;
  border: 1px solid #413d38;
  color: #d6d3d1;
  border-radius: 8px;
  padding: 9px;
  font-weight: 700;
  cursor: pointer;
}

.btn-reset:hover {
  background: #383531;
}

@media (max-width: 980px) {
  .learn-wrap {
    grid-template-columns: 1fr;
  }
  .board-wrapper {
    max-width: 480px;
    margin: 0 auto;
  }
}
</style>