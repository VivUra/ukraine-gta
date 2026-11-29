import { Chess } from 'chess.js'

export const BOT_CATEGORIES = [
  {
    id: 'novice',
    title: 'Для новачків',
    badge: '5 ботів',
    bots: [
      {
        id: 'marko',
        name: 'Marko',
        elo: 400,
        flag: '🇺🇦',
        avatar: '🧔',
        bg: '#3b82f6',
        tagline: 'Тільки вчуся пересувати фігури. Зіграємо по фану!',
        level: 1,
        phrases: {
          start: 'Подивимось, що ми можемо вигадати на дошці!',
          capture: 'Ой, здається я це не помітив...',
          botCapture: 'Пішаки, пішаки... Я експерт у їхньому збиранні!',
          check: 'Ого, шах! Треба рятувати короля.',
          win: 'Ура! Вийшло перемогти!',
          lose: 'Гарна партія! Наступного разу буду уважнішим.'
        }
      },
      {
        id: 'james',
        name: 'James',
        elo: 550,
        flag: '🇺🇸',
        avatar: '👨🏻',
        bg: '#10b981',
        tagline: 'Люблю швидкі атаки і не люблю довго думати.',
        level: 2,
        phrases: {
          start: 'Глянемо, як ти граєш у шахи!',
          capture: 'Ага, це загроза. Удачі!',
          botCapture: 'Мої фігури вже зголодніли!',
          check: 'Сюрприз! Шах твоєму королю.',
          win: 'Чудова перемога! Зіграємо ще?',
          lose: 'Ти грав дуже впевнено, вітаю!'
        }
      }
    ]
  },
  {
    id: 'beginner',
    title: 'Початківець',
    badge: '15 ботів',
    bots: [
      {
        id: 'olena',
        name: 'Olena',
        elo: 850,
        flag: '🇺🇦',
        avatar: '👩🏼',
        bg: '#8b5cf6',
        tagline: 'Обожнюю італійську партію та хитрі вилки конем.',
        level: 3,
        phrases: {
          start: 'Бажаю цікавої та чесної гри!',
          capture: 'Непоганий хід, але в мене є відповідь.',
          botCapture: 'Ця фігура мені ще знадобиться!',
          check: 'Шах! Куди тепер підеш?',
          win: 'Дякую за партію! Було весело.',
          lose: 'Чудова комбінація, я програла.'
        }
      },
      {
        id: 'taras',
        name: 'Taras',
        elo: 1000,
        flag: '🇺🇦',
        avatar: '🧑🏽',
        bg: '#f59e0b',
        tagline: 'Намагаюся контролювати центр і не зівати ферзя.',
        level: 4,
        phrases: {
          start: 'Боротьба за центр починається прямо зараз!',
          capture: 'Розмін на твою користь? Подивимось.',
          botCapture: 'Забираю без роздумів!',
          check: 'Шах! Тримай оборону.',
          win: 'Цього разу тактика була на моєму боці.',
          lose: 'Сильна гра, заслужена перемога!'
        }
      }
    ]
  },
  {
    id: 'intermediate',
    title: 'Середній рівень',
    badge: '15 ботів',
    bots: [
      {
        id: 'bohdan',
        name: 'Bohdan',
        elo: 1350,
        flag: '🇺🇦',
        avatar: '🧔🏻',
        bg: '#0ea5e9',
        tagline: 'Клубний гравець. Знаю основні дебюти та ендшпілі.',
        level: 5,
        phrases: {
          start: 'Покажи свою найкращу підготовку!',
          capture: 'Цікаве продовження, позиція загострюється.',
          botCapture: 'Матеріальна перевага вирішує.',
          check: 'Точний шах у потрібний момент.',
          win: 'Ендшпіль був за мною.',
          lose: 'Браво! Ти переграв мене позиційно.'
        }
      },
      {
        id: 'solomiya',
        name: 'Solomiya',
        elo: 1550,
        flag: '🇺🇦',
        avatar: '👩🏻',
        bg: '#ec4899',
        tagline: 'Люблю закриті позиції та тонкі позиційні маневри.',
        level: 6,
        phrases: {
          start: 'Сподіваюся, ти готовий до глибокої стратегії.',
          capture: 'Ти відкриваєш лінії — це може бути небезпечно.',
          botCapture: 'Точний розрахунок!',
          check: 'Шах. Тиск на короля зростає.',
          win: 'Стратегія спрацювала бездоганно.',
          lose: 'Ти знайшов усі найкращі ходи!'
        }
      }
    ]
  },
  {
    id: 'advanced',
    title: 'Розширений',
    badge: '10 ботів',
    bots: [
      {
        id: 'kobzar',
        name: 'Kobzar',
        elo: 1900,
        flag: '🇺🇦',
        avatar: '👴🏻',
        bg: '#d97706',
        tagline: 'Кандидат у майстри спорту. Помилок не пробачаю.',
        level: 7,
        phrases: {
          start: 'Кожен темп має значення. Починаймо.',
          capture: 'Подивимось, чи виправдана ця жертва.',
          botCapture: 'Ти залишив слабкість — я нею скористався.',
          check: 'Шах. Ініціатива повністю в моїх руках.',
          win: 'Досвід бере своє.',
          lose: 'Блискуча партія, знімаю капелюха!'
        }
      }
    ]
  },
  {
    id: 'master',
    title: 'Майстер',
    badge: '10 ботів',
    bots: [
      {
        id: 'grandmaster_ua',
        name: 'Гросмейстер UA',
        elo: 2500,
        flag: '🇺🇦',
        avatar: '👑',
        bg: '#81b64c',
        tagline: 'Максимальний рівень розрахунку. Спробуй втримати нічию!',
        level: 8,
        phrases: {
          start: 'Граємо на повну силу. Удачі!',
          capture: 'Цікаво. Я вже прорахував наслідки.',
          botCapture: 'Точність — ввічливість королів.',
          check: 'Шах. Захист стає критично складним.',
          win: 'Бездоганна техніка.',
          lose: 'Неймовірно! Ти зіграв на рівні гросмейстера!'
        }
      }
    ]
  }
]

// Визначення назви дебюту за першими ходами
const OPENINGS = [
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: 'Italian Game (Італійська партія)' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: 'Ruy Lopez (Іспанська партія)' },
  { moves: ['e4', 'c5'], name: 'Sicilian Defense (Сицилійський захист)' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'exd5'], name: 'French Defense: Exchange Variation' },
  { moves: ['e4', 'e6'], name: 'French Defense (Французький захист)' },
  { moves: ['e4', 'c6'], name: 'Caro-Kann Defense (Захист Каро-Канн)' },
  { moves: ['d4', 'd5', 'c4'], name: "Queen's Gambit (Ферзевий гамбіт)" },
  { moves: ['d4', 'Nf6', 'c4', 'g6'], name: "King's Indian Defense (Староіндійський захист)" },
  { moves: ['e4', 'e5'], name: "King's Pawn Game" },
  { moves: ['d4', 'd5'], name: "Queen's Pawn Game" },
  { moves: ['c4'], name: 'English Opening (Англійський початок)' }
]

export function detectOpening(historySan) {
  for (const op of OPENINGS) {
    if (op.moves.length <= historySan.length) {
      const match = op.moves.every((m, i) => historySan[i] === m)
      if (match) return op.name
    }
  }
  return historySan.length ? 'Початкова стадія партії' : 'Нова партія'
}

// Позиційні таблиці для оцінки сили позиції
const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 }

const PST_PAWN = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 25, 25, 10, 5, 5],
  [0, 0, 0, 20, 20, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0]
]

const PST_KNIGHT = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50]
]

function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999
  }
  if (chess.isDraw()) return 0

  const board = chess.board()
  let total = 0

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c]
      if (!piece) continue
      let val = PIECE_VALUES[piece.type] || 0
      const rowIdx = piece.color === 'w' ? r : 7 - r

      if (piece.type === 'p') val += PST_PAWN[rowIdx][c]
      else if (piece.type === 'n') val += PST_KNIGHT[rowIdx][c]

      total += piece.color === 'w' ? val : -val
    }
  }
  return total
}

function minimax(chess, depth, alpha, beta, isMaximizing) {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess)
  }

  const moves = chess.moves({ verbose: true })
  // Сортуємо взяття першими для швидшого відсікання
  moves.sort((a, b) => (b.captured ? 10 : 0) - (a.captured ? 10 : 0))

  if (isMaximizing) {
    let maxEval = -Infinity
    for (const move of moves) {
      chess.move(move)
      const ev = minimax(chess, depth - 1, alpha, beta, false)
      chess.undo()
      maxEval = Math.max(maxEval, ev)
      alpha = Math.max(alpha, ev)
      if (beta <= alpha) break
    }
    return maxEval
  } else {
    let minEval = Infinity
    for (const move of moves) {
      chess.move(move)
      const ev = minimax(chess, depth - 1, alpha, beta, true)
      chess.undo()
      minEval = Math.min(minEval, ev)
      beta = Math.min(beta, ev)
      if (beta <= alpha) break
    }
    return minEval
  }
}

// Головна функція вибору ходу бота залежно від його рівня (1..8)
export function computeBotMove(fen, level = 3) {
  const chess = new Chess(fen)
  const moves = chess.moves({ verbose: true })
  if (moves.length === 0) return null

  // Рівень 1 (400 Elo): майже випадкові ходи з невеликим пріоритетом взяття
  if (level === 1) {
    if (Math.random() < 0.72) {
      return moves[Math.floor(Math.random() * moves.length)]
    }
  }

  // Рівень 2 (550 Elo): 45% випадкових ходів, 55% глибина 1
  if (level === 2 && Math.random() < 0.45) {
    return moves[Math.floor(Math.random() * moves.length)]
  }

  const depth = level <= 2 ? 1 : level <= 4 ? 2 : level <= 7 ? 3 : 3
  const isWhite = chess.turn() === 'w'

  const scoredMoves = moves.map((move) => {
    chess.move(move)
    const score = minimax(chess, depth - 1, -Infinity, Infinity, !isWhite)
    chess.undo()
    // Додаємо легкий шум для середніх рівнів, щоб бот грав природніше
    const noise = level < 7 ? (Math.random() - 0.5) * (8 - level) * 18 : 0
    return { move, score: score + noise }
  })

  scoredMoves.sort((a, b) => (isWhite ? b.score - a.score : a.score - b.score))

  // Для рівнів 3-4 іноді беремо 2-й або 3-й за силою хід
  if (level <= 4 && scoredMoves.length > 2 && Math.random() < 0.3) {
    return scoredMoves[1].move
  }

  return scoredMoves[0].move
}