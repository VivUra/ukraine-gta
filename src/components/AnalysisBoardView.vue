<template>
    <section class="analysis-page">
      <div class="analysis-container">
        <!-- Верхній заголовок -->
        <div class="analysis-topbar">
          <div>
            <h1>🔍 Аналіз партій та позицій</h1>
            <p>Досліджуйте варіанти, розставляйте власні позиції та оцінюйте перевагу сторін</p>
          </div>
  
          <div class="mode-switcher">
            <button
              type="button"
              class="mode-btn"
              :class="{ active: boardMode === 'play' }"
              @click="switchMode('play')"
            >
              ♟️ Аналіз ходів
            </button>
            <button
              type="button"
              class="mode-btn"
              :class="{ active: boardMode === 'editor' }"
              @click="switchMode('editor')"
            >
              🛠️ Редактор дошки
            </button>
          </div>
        </div>
  
        <!-- Основна робоча зона: Шкала + Дошка + Права панель -->
        <div class="analysis-workspace">
          <!-- ШКАЛА ОЦІНКИ ПОЗИЦІЇ -->
          <div class="eval-bar-wrapper" :title="`Оцінка позиції: ${evalDisplayText}`">
            <div class="eval-bar-outer" :class="{ flipped: isFlipped }">
              <div
                class="eval-bar-black"
                :style="{ height: `${blackBarPercent}%` }"
              >
                <span v-if="evalScore < 0" class="eval-num top">{{ evalDisplayText }}</span>
              </div>
              <div
                class="eval-bar-white"
                :style="{ height: `${whiteBarPercent}%` }"
              >
                <span v-if="evalScore >= 0" class="eval-num bottom">{{ evalDisplayText }}</span>
              </div>
              <div class="eval-midline"></div>
            </div>
            <div class="eval-caption">{{ evalDisplayText }}</div>
          </div>
  
          <!-- ШАХОВА ДОШКА -->
          <div class="board-column">
            <div class="board-player-strip">
              <span>{{ isFlipped ? '♔ Білі' : '♚ Чорні' }}</span>
              <span class="material-diff" v-if="topMaterialAdvantage > 0">
                +{{ topMaterialAdvantage }}
              </span>
            </div>
  
            <div class="chessboard-grid">
              <div
                v-for="cell in renderedSquares"
                :key="cell.sq"
                class="board-square"
                :class="[
                  cell.isLight ? 'light' : 'dark',
                  {
                    selected: selectedSquare === cell.sq,
                    'last-move': lastMoveSquares.includes(cell.sq),
                    'legal-target': legalTargets.includes(cell.sq) && !cell.piece,
                    'legal-capture': legalTargets.includes(cell.sq) && cell.piece,
                    'king-check': checkedKingSquare === cell.sq
                  }
                ]"
                @click="handleSquareClick(cell.sq)"
                @contextmenu.prevent="handleRightClickSquare(cell.sq)"
              >
                <!-- Координати -->
                <span v-if="cell.showRank" class="coord-rank">{{ cell.rankLabel }}</span>
                <span v-if="cell.showFile" class="coord-file">{{ cell.fileLabel }}</span>
  
                <!-- Індикатор доступного ходу -->
                <span v-if="legalTargets.includes(cell.sq) && !cell.piece" class="move-dot"></span>
  
                <!-- Фігура -->
                <span
                  v-if="cell.piece"
                  class="chess-piece"
                  :class="cell.piece.color === 'w' ? 'piece-white' : 'piece-black'"
                >
                  {{ PIECE_SYMBOLS[cell.piece.color + cell.piece.type] }}
                </span>
              </div>
            </div>
  
            <div class="board-player-strip">
              <span>{{ isFlipped ? '♚ Чорні' : '♔ Білі' }}</span>
              <span class="material-diff" v-if="bottomMaterialAdvantage > 0">
                +{{ bottomMaterialAdvantage }}
              </span>
            </div>
  
            <!-- Панель інструментів під дошкою -->
            <div class="board-bottom-controls">
              <button type="button" class="ctrl-btn" @click="isFlipped = !isFlipped">
                🔄 Перевернути
              </button>
              <button type="button" class="ctrl-btn" @click="resetToStartPosition">
                ⏮️ Початкова позиція
              </button>
              <button
                v-if="boardMode === 'editor'"
                type="button"
                class="ctrl-btn danger"
                @click="clearBoardCompletely"
              >
                🗑️ Очистити дошку
              </button>
            </div>
          </div>
  
          <!-- ПРАВА ПАНЕЛЬ: АНАЛІЗ АБО РЕДАКТОР ФІГУР -->
          <div class="right-inspector-panel">
            <!-- Блок оцінки рушія -->
            <div class="inspector-card engine-box">
              <div class="engine-header">
                <span class="eval-pill" :class="evalScore >= 0 ? 'white-adv' : 'black-adv'">
                  {{ evalDisplayText }}
                </span>
                <span class="engine-status">{{ positionStatusText }}</span>
              </div>
  
              <div v-if="bestMoveSuggestion" class="best-move-row">
                <span class="bm-label">Найкращий хід:</span>
                <strong class="bm-move">{{ bestMoveSuggestion.san }}</strong>
                <button
                  v-if="boardMode === 'play'"
                  type="button"
                  class="btn-apply-bm"
                  @click="playBestMove"
                >
                  Зробити хід
                </button>
              </div>
            </div>
  
            <!-- ПАНЕЛЬ РЕДАКТОРА ПОЗИЦІЇ -->
            <div v-if="boardMode === 'editor'" class="inspector-card editor-box">
              <h3>🛠️ Палітра розстановки фігур</h3>
              <p class="editor-hint">
                Оберіть фігуру нижче та натисніть на клітинку дошки. Повторний клік по тій самій фігурі видаляє її.
              </p>
  
              <div class="palette-group">
                <span class="palette-label">Білі фігури:</span>
                <div class="palette-row">
                  <button
                    v-for="pType in ['k', 'q', 'r', 'b', 'n', 'p']"
                    :key="'w' + pType"
                    type="button"
                    class="palette-piece-btn"
                    :class="{ active: editorTool === `w_${pType}` }"
                    @click="editorTool = `w_${pType}`"
                  >
                    <span class="piece-white">{{ PIECE_SYMBOLS['w' + pType] }}</span>
                  </button>
                </div>
              </div>
  
              <div class="palette-group">
                <span class="palette-label">Чорні фігури:</span>
                <div class="palette-row">
                  <button
                    v-for="pType in ['k', 'q', 'r', 'b', 'n', 'p']"
                    :key="'b' + pType"
                    type="button"
                    class="palette-piece-btn"
                    :class="{ active: editorTool === `b_${pType}` }"
                    @click="editorTool = `b_${pType}`"
                  >
                    <span class="piece-black">{{ PIECE_SYMBOLS['b' + pType] }}</span>
                  </button>
                </div>
              </div>
  
              <div class="palette-tools-row">
                <button
                  type="button"
                  class="tool-action-btn"
                  :class="{ active: editorTool === 'eraser' }"
                  @click="editorTool = 'eraser'"
                >
                  🧹 Видалити фігуру (Гумка)
                </button>
                <button
                  type="button"
                  class="tool-action-btn"
                  :class="{ active: editorTool === 'move' }"
                  @click="editorTool = 'move'"
                >
                  ✋ Перемістити фігуру
                </button>
              </div>
  
              <div class="turn-selector-row">
                <label>Черга ходу:</label>
                <select v-model="turnColor" @change="recalculateAnalysis">
                  <option value="w">♔ Хід білих</option>
                  <option value="b">♚ Хід чорних</option>
                </select>
              </div>
  
              <div v-if="editorValidationWarning" class="editor-warning">
                ⚠️ {{ editorValidationWarning }}
              </div>
            </div>
  
            <!-- ПАНЕЛЬ ІСТОРІЇ ХОДІВ (РЕЖИМ АНАЛІЗУ) -->
            <div v-else class="inspector-card moves-box">
              <div class="moves-head">
                <h3>📜 Запис партії (Нотація)</h3>
                <div class="nav-arrows">
                  <button
                    type="button"
                    class="arrow-btn"
                    :disabled="currentPly <= 0"
                    title="На початок"
                    @click="jumpToPly(0)"
                  >
                    ⏮
                  </button>
                  <button
                    type="button"
                    class="arrow-btn"
                    :disabled="currentPly <= 0"
                    title="Назад"
                    @click="jumpToPly(currentPly - 1)"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    class="arrow-btn"
                    :disabled="currentPly >= moveHistory.length"
                    title="Вперед"
                    @click="jumpToPly(currentPly + 1)"
                  >
                    ▶
                  </button>
                  <button
                    type="button"
                    class="arrow-btn"
                    :disabled="currentPly >= moveHistory.length"
                    title="В кінець"
                    @click="jumpToPly(moveHistory.length)"
                  >
                    ⏭
                  </button>
                </div>
              </div>
  
              <div class="moves-list-scroll">
                <div v-if="movePairs.length === 0" class="empty-moves">
                  Зробіть перший хід на дошці або завантажте FEN-позицію нижче.
                </div>
  
                <div v-for="pair in movePairs" :key="pair.moveNumber" class="move-pair-row">
                  <span class="move-num">{{ pair.moveNumber }}.</span>
                  <button
                    type="button"
                    class="move-san-btn"
                    :class="{ active: currentPly === pair.whitePly }"
                    @click="jumpToPly(pair.whitePly)"
                  >
                    {{ pair.whiteSan }}
                  </button>
                  <button
                    v-if="pair.blackSan"
                    type="button"
                    class="move-san-btn"
                    :class="{ active: currentPly === pair.blackPly }"
                    @click="jumpToPly(pair.blackPly)"
                  >
                    {{ pair.blackSan }}
                  </button>
                </div>
              </div>
            </div>
  
            <!-- ІМПОРТ / ЕКСПОРТ FEN -->
            <div class="inspector-card fen-box">
              <label>FEN-код позиції:</label>
              <div class="fen-input-row">
                <input
                  v-model="fenInput"
                  type="text"
                  placeholder="Вставте FEN-рядок..."
                />
                <button type="button" class="btn-dark-sm" @click="applyFenFromInput">
                  Завантажити
                </button>
                <button type="button" class="btn-dark-sm" @click="copyFen">
                  {{ fenCopied ? '✓' : 'Копіювати' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </template>
  
  <script setup>
  import { ref, computed, onMounted } from 'vue'
  import { Chess } from 'chess.js'
  
  const PIECE_SYMBOLS = {
    wk: '♔',
    wq: '♕',
    wr: '♖',
    wb: '♗',
    wn: '♘',
    wp: '♙',
    bk: '♚',
    bq: '♛',
    br: '♜',
    bb: '♝',
    bn: '♞',
    bp: '♟'
  }
  
  const PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 0
  }
  
  // Позиційні таблиці (Piece-Square Tables) для оцінки активності фігур
  const PST = {
    p: [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [50, 50, 50, 50, 50, 50, 50, 50],
      [10, 10, 20, 30, 30, 20, 10, 10],
      [5,  5, 10, 25, 25, 10,  5,  5],
      [0,  0,  0, 20, 20,  0,  0,  0],
      [5, -5,-10,  0,  0,-10, -5,  5],
      [5, 10, 10,-20,-20, 10, 10,  5],
      [0,  0,  0,  0,  0,  0,  0,  0]
    ],
    n: [
      [-50,-40,-30,-30,-30,-30,-40,-50],
      [-40,-20,  0,  0,  0,  0,-20,-40],
      [-30,  0, 10, 15, 15, 10,  0,-30],
      [-30,  5, 15, 20, 20, 15,  5,-30],
      [-30,  0, 15, 20, 20, 15,  0,-30],
      [-30,  5, 10, 15, 15, 10,  5,-30],
      [-40,-20,  0,  5,  5,  0,-20,-40],
      [-50,-40,-30,-30,-30,-30,-40,-50]
    ],
    b: [
      [-20,-10,-10,-10,-10,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5, 10, 10,  5,  0,-10],
      [-10,  5,  5, 10, 10,  5,  5,-10],
      [-10,  0, 10, 10, 10, 10,  0,-10],
      [-10, 10, 10, 10, 10, 10, 10,-10],
      [-10,  5,  0,  0,  0,  0,  5,-10],
      [-20,-10,-10,-10,-10,-10,-10,-20]
    ],
    r: [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [5, 10, 10, 10, 10, 10, 10,  5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [0,  0,  0,  5,  5,  0,  0,  0]
    ],
    q: [
      [-20,-10,-10, -5, -5,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5,  5,  5,  5,  0,-10],
      [-5,  0,  5,  5,  5,  5,  0, -5],
      [0,  0,  5,  5,  5,  5,  0, -5],
      [-10,  5,  5,  5,  5,  5,  0,-10],
      [-10,  0,  5,  0,  0,  0,  0,-10],
      [-20,-10,-10, -5, -5,-10,-10,-20]
    ],
    k: [
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-20,-30,-30,-40,-40,-30,-30,-20],
      [-10,-20,-20,-20,-20,-20,-20,-10],
      [20, 20,  0,  0,  0,  0, 20, 20],
      [20, 30, 10,  0,  0, 10, 30, 20]
    ]
  }
  
  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']
  
  // Стан дошки (карта клітинок 'e4' -> { type: 'p', color: 'w' })
  const boardMap = ref({})
  const turnColor = ref('w')
  const isFlipped = ref(false)
  const boardMode = ref('play') // 'play' | 'editor'
  const editorTool = ref('w_q') // 'w_q' | 'b_n' | 'eraser' | 'move'
  
  const selectedSquare = ref(null)
  const legalTargets = ref([])
  const lastMoveSquares = ref([])
  
  // Історія ходів
  const baseFen = ref(new Chess().fen())
  const moveHistory = ref([]) // [{ san, from, to, fen }]
  const currentPly = ref(0)
  
  // Оцінка та найкращий хід
  const evalScore = ref(0.2) // в пішаках (+ на користь білих, - на користь чорних)
  const mateInMoves = ref(null)
  const bestMoveSuggestion = ref(null)
  const positionStatusText = ref('Рівна позиція')
  const editorValidationWarning = ref('')
  
  const fenInput = ref('')
  const fenCopied = ref(false)
  
  // Ініціалізація з Chess.js
  const syncMapFromChess = (chessInstance) => {
    const map = {}
    const b = chessInstance.board()
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c]
        if (cell) {
          map[cell.square] = { type: cell.type, color: cell.color }
        }
      }
    }
    boardMap.value = map
    turnColor.value = chessInstance.turn()
    fenInput.value = chessInstance.fen()
  }
  
  // Статична оцінка дошки в сантипішаках (з точки зору білих)
  const evaluateChessPosition = (chessInstance) => {
    if (chessInstance.isCheckmate()) {
      return chessInstance.turn() === 'w' ? -99999 : 99999
    }
    if (chessInstance.isDraw() || chessInstance.isStalemate() || chessInstance.isThreefoldRepetition()) {
      return 0
    }
  
    let totalCp = 0
    const b = chessInstance.board()
  
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c]
        if (!cell) continue
        const baseVal = PIECE_VALUES[cell.type] || 0
        const pstTable = PST[cell.type]
        const pstRow = cell.color === 'w' ? r : 7 - r
        const posBonus = pstTable ? pstTable[pstRow][c] : 0
  
        if (cell.color === 'w') {
          totalCp += baseVal + posBonus
        } else {
          totalCp -= baseVal + posBonus
        }
      }
    }
  
    // Невеликий бонус за право ходу
    totalCp += chessInstance.turn() === 'w' ? 15 : -15
    return totalCp
  }
  
  // Пошук найкращого ходу (глибина 2 півходи з альфа-бета оцінкою)
  const findBestMoveAndEval = (chessInstance) => {
    const moves = chessInstance.moves({ verbose: true })
    if (moves.length === 0) {
      const rawCp = evaluateChessPosition(chessInstance)
      return {
        cp: rawCp,
        bestMove: null
      }
    }
  
    const isWhiteTurn = chessInstance.turn() === 'w'
    let bestMove = moves[0]
    let bestVal = isWhiteTurn ? -Infinity : Infinity
  
    // Сортуємо взяття та шахи наперед для швидшої оцінки
    moves.sort((a, b) => (b.captured ? 10 : 0) - (a.captured ? 10 : 0))
  
    for (const m of moves) {
      chessInstance.move(m)
  
      if (chessInstance.isCheckmate()) {
        chessInstance.undo()
        return {
          cp: isWhiteTurn ? 99999 : -99999,
          bestMove: m
        }
      }
  
      // Відповідь суперника (1 півхід)
      const oppMoves = chessInstance.moves({ verbose: true })
      let replyEval = evaluateChessPosition(chessInstance)
  
      if (oppMoves.length > 0) {
        let extremeOpp = isWhiteTurn ? Infinity : -Infinity
        for (const om of oppMoves) {
          chessInstance.move(om)
          const sc = evaluateChessPosition(chessInstance)
          chessInstance.undo()
          if (isWhiteTurn) {
            if (sc < extremeOpp) extremeOpp = sc
          } else {
            if (sc > extremeOpp) extremeOpp = sc
          }
        }
        replyEval = extremeOpp
      }
  
      chessInstance.undo()
  
      if (isWhiteTurn) {
        if (replyEval > bestVal) {
          bestVal = replyEval
          bestMove = m
        }
      } else {
        if (replyEval < bestVal) {
          bestVal = replyEval
          bestMove = m
        }
      }
    }
  
    return {
      cp: bestVal,
      bestMove
    }
  }
  
  // Побудова FEN з поточної карти editor-дошки
  const buildFenFromEditorMap = () => {
    let rows = []
    for (let r = 0; r < 8; r++) {
      let emptyCount = 0
      let rowStr = ''
      for (let c = 0; c < 8; c++) {
        const sq = FILES[c] + RANKS[r]
        const p = boardMap.value[sq]
        if (!p) {
          emptyCount++
        } else {
          if (emptyCount > 0) {
            rowStr += emptyCount
            emptyCount = 0
          }
          const ch = p.color === 'w' ? p.type.toUpperCase() : p.type.toLowerCase()
          rowStr += ch
        }
      }
      if (emptyCount > 0) rowStr += emptyCount
      rows.push(rowStr)
    }
    return `${rows.join('/')} ${turnColor.value} - - 0 1`
  }
  
  const recalculateAnalysis = () => {
    editorValidationWarning.value = ''
    const fen = boardMode.value === 'editor' ? buildFenFromEditorMap() : fenInput.value
    fenInput.value = fen
  
    // Перевіряємо наявність обох королів
    const pieces = Object.values(boardMap.value)
    const whiteKings = pieces.filter((p) => p.color === 'w' && p.type === 'k').length
    const blackKings = pieces.filter((p) => p.color === 'b' && p.type === 'k').length
  
    if (whiteKings !== 1 || blackKings !== 1) {
      editorValidationWarning.value =
        'Для коректної оцінки та ходів на дошці має бути рівно один білий і один чорний король.'
      bestMoveSuggestion.value = null
      mateInMoves.value = null
      positionStatusText.value = 'Неповна позиція'
  
      // Рахуємо суто матеріальну різницю
      let mat = 0
      for (const p of pieces) {
        const v = (PIECE_VALUES[p.type] || 0) / 100
        mat += p.color === 'w' ? v : -v
      }
      evalScore.value = Number(mat.toFixed(1))
      return
    }
  
    try {
      const chess = new Chess(fen)
      const { cp, bestMove } = findBestMoveAndEval(chess)
      bestMoveSuggestion.value = bestMove
  
      if (Math.abs(cp) >= 90000) {
        mateInMoves.value = cp > 0 ? 1 : -1
        evalScore.value = cp > 0 ? 99 : -99
        positionStatusText.value = chess.isCheckmate()
          ? 'Мат!'
          : cp > 0
            ? 'Форсований мат білих'
            : 'Форсований мат чорних'
      } else {
        mateInMoves.value = null
        const pawns = Number((cp / 100).toFixed(1))
        evalScore.value = pawns
  
        if (chess.isDraw() || chess.isStalemate()) {
          positionStatusText.value = 'Нічия'
        } else if (Math.abs(pawns) < 0.4) {
          positionStatusText.value = 'Рівна позиція'
        } else if (pawns >= 3.0) {
          positionStatusText.value = 'Вирішальна перевага білих'
        } else if (pawns > 0) {
          positionStatusText.value = 'Перевага білих'
        } else if (pawns <= -3.0) {
          positionStatusText.value = 'Вирішальна перевага чорних'
        } else {
          positionStatusText.value = 'Перевага чорних'
        }
      }
    } catch (e) {
      editorValidationWarning.value = 'Некоректна позиція (перевірте, чи не перебуває король під неможливим шахом).'
      bestMoveSuggestion.value = null
    }
  }
  
  // Відображення тексту шкали оцінки (+1.4, -2.5, M1, 0.0)
  const evalDisplayText = computed(() => {
    if (mateInMoves.value !== null) {
      return mateInMoves.value > 0 ? `M${mateInMoves.value}` : `-M${Math.abs(mateInMoves.value)}`
    }
    const val = evalScore.value
    if (Math.abs(val) < 0.05) return '0.0'
    return val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)
  })
  
  // Відсоток заповнення білої та чорної частини шкали (сигмоїда)
  const whiteBarPercent = computed(() => {
    if (mateInMoves.value !== null) {
      return mateInMoves.value > 0 ? 96 : 4
    }
    const clamped = Math.max(-10, Math.min(10, evalScore.value))
    const pct = 50 + 46 * (2 / (1 + Math.exp(-0.45 * clamped)) - 1)
    return Math.round(pct)
  })
  
  const blackBarPercent = computed(() => 100 - whiteBarPercent.value)
  
  // Рендер 64 клітинок з урахуванням перевертання дошки
  const renderedSquares = computed(() => {
    const rOrder = isFlipped.value ? [...RANKS].reverse() : RANKS
    const fOrder = isFlipped.value ? [...FILES].reverse() : FILES
    const list = []
  
    for (let rIdx = 0; rIdx < 8; rIdx++) {
      for (let fIdx = 0; fIdx < 8; fIdx++) {
        const rank = rOrder[rIdx]
        const file = fOrder[fIdx]
        const sq = file + rank
        const origR = RANKS.indexOf(rank)
        const origF = FILES.indexOf(file)
        const isLight = (origR + origF) % 2 === 0
  
        list.push({
          sq,
          isLight,
          piece: boardMap.value[sq] || null,
          showRank: fIdx === 0,
          rankLabel: rank,
          showFile: rIdx === 7,
          fileLabel: file
        })
      }
    }
    return list
  })
  
  const checkedKingSquare = computed(() => {
    try {
      const chess = new Chess(fenInput.value)
      if (!chess.inCheck()) return null
      const turn = chess.turn()
      for (const [sq, p] of Object.entries(boardMap.value)) {
        if (p.color === turn && p.type === 'k') return sq
      }
    } catch (e) {}
    return null
  })
  
  // Матеріальна перевага над/під дошкою
  const materialDiff = computed(() => {
    let wMat = 0
    let bMat = 0
    for (const p of Object.values(boardMap.value)) {
      const val = Math.round((PIECE_VALUES[p.type] || 0) / 100)
      if (p.color === 'w') wMat += val
      else bMat += val
    }
    return wMat - bMat
  })
  
  const topMaterialAdvantage = computed(() => {
    if (isFlipped.value) return materialDiff.value > 0 ? materialDiff.value : 0
    return materialDiff.value < 0 ? Math.abs(materialDiff.value) : 0
  })
  
  const bottomMaterialAdvantage = computed(() => {
    if (isFlipped.value) return materialDiff.value < 0 ? Math.abs(materialDiff.value) : 0
    return materialDiff.value > 0 ? materialDiff.value : 0
  })
  
  // Групування ходів у пари (1. e4 e5)
  const movePairs = computed(() => {
    const pairs = []
    for (let i = 0; i < moveHistory.value.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        whiteSan: moveHistory.value[i]?.san,
        whitePly: i + 1,
        blackSan: moveHistory.value[i + 1]?.san || '',
        blackPly: i + 2
      })
    }
    return pairs
  })
  
  // Перемикання між «Аналіз ходів» та «Редактор дошки»
  const switchMode = (newMode) => {
    if (boardMode.value === newMode) return
    selectedSquare.value = null
    legalTargets.value = []
  
    if (newMode === 'play') {
      const fen = buildFenFromEditorMap()
      try {
        const chess = new Chess(fen)
        baseFen.value = chess.fen()
        moveHistory.value = []
        currentPly.value = 0
        lastMoveSquares.value = []
        syncMapFromChess(chess)
        boardMode.value = 'play'
        recalculateAnalysis()
      } catch (e) {
        alert('Неможливо перейти в режим ходів: перевірте наявність обох королів та коректність позиції.')
      }
    } else {
      boardMode.value = 'editor'
      recalculateAnalysis()
    }
  }
  
  // Клік по клітинці дошки
  const handleSquareClick = (sq) => {
    if (boardMode.value === 'editor') {
      handleEditorSquareClick(sq)
    } else {
      handlePlaySquareClick(sq)
    }
  }
  
  // Клік у режимі редактора (розстановка / видалення / переміщення)
  const handleEditorSquareClick = (sq) => {
    const nextMap = { ...boardMap.value }
  
    if (editorTool.value === 'eraser') {
      delete nextMap[sq]
      boardMap.value = nextMap
      recalculateAnalysis()
      return
    }
  
    if (editorTool.value === 'move') {
      if (!selectedSquare.value) {
        if (nextMap[sq]) selectedSquare.value = sq
      } else {
        if (selectedSquare.value !== sq && nextMap[selectedSquare.value]) {
          nextMap[sq] = nextMap[selectedSquare.value]
          delete nextMap[selectedSquare.value]
          boardMap.value = nextMap
          recalculateAnalysis()
        }
        selectedSquare.value = null
      }
      return
    }
  
    // Обрана конкретна фігура (напр. 'w_q')
    const [color, type] = editorTool.value.split('_')
    const existing = nextMap[sq]
  
    // Якщо клікнули тією самою фігурою по клітинці, де вона вже стоїть — видаляємо її
    if (existing && existing.color === color && existing.type === type) {
      delete nextMap[sq]
    } else {
      nextMap[sq] = { color, type }
    }
  
    boardMap.value = nextMap
    recalculateAnalysis()
  }
  
  // Правий клік у редакторі миттєво видаляє фігуру з клітинки
  const handleRightClickSquare = (sq) => {
    if (boardMode.value !== 'editor') return
    if (boardMap.value[sq]) {
      const nextMap = { ...boardMap.value }
      delete nextMap[sq]
      boardMap.value = nextMap
      recalculateAnalysis()
    }
  }
  
  // Клік у режимі аналізу (виконання шахових ходів)
  const handlePlaySquareClick = (sq) => {
    const chess = new Chess(fenInput.value)
  
    // Якщо вже обрана фігура і клікнули по доступному полю — робимо хід
    if (selectedSquare.value && legalTargets.value.includes(sq)) {
      const moveObj = chess.move({
        from: selectedSquare.value,
        to: sq,
        promotion: 'q'
      })
  
      if (moveObj) {
        // Якщо ми були всередині історії і зробили новий хід — обрізаємо стару гілку
        const sliced = moveHistory.value.slice(0, currentPly.value)
        sliced.push({
          san: moveObj.san,
          from: moveObj.from,
          to: moveObj.to,
          fen: chess.fen()
        })
        moveHistory.value = sliced
        currentPly.value = sliced.length
        lastMoveSquares.value = [moveObj.from, moveObj.to]
  
        selectedSquare.value = null
        legalTargets.value = []
        syncMapFromChess(chess)
        recalculateAnalysis()
        return
      }
    }
  
    // Вибір нової фігури поточного гравця
    const piece = boardMap.value[sq]
    if (piece && piece.color === chess.turn()) {
      selectedSquare.value = sq
      const moves = chess.moves({ square: sq, verbose: true })
      legalTargets.value = moves.map((m) => m.to)
    } else {
      selectedSquare.value = null
      legalTargets.value = []
    }
  }
  
  const playBestMove = () => {
    if (!bestMoveSuggestion.value || boardMode.value !== 'play') return
    const chess = new Chess(fenInput.value)
    const m = chess.move(bestMoveSuggestion.value)
    if (!m) return
  
    const sliced = moveHistory.value.slice(0, currentPly.value)
    sliced.push({
      san: m.san,
      from: m.from,
      to: m.to,
      fen: chess.fen()
    })
    moveHistory.value = sliced
    currentPly.value = sliced.length
    lastMoveSquares.value = [m.from, m.to]
    selectedSquare.value = null
    legalTargets.value = []
    syncMapFromChess(chess)
    recalculateAnalysis()
  }
  
  const jumpToPly = (plyIndex) => {
    if (plyIndex < 0 || plyIndex > moveHistory.value.length) return
    currentPly.value = plyIndex
    selectedSquare.value = null
    legalTargets.value = []
  
    if (plyIndex === 0) {
      const chess = new Chess(baseFen.value)
      lastMoveSquares.value = []
      syncMapFromChess(chess)
    } else {
      const entry = moveHistory.value[plyIndex - 1]
      const chess = new Chess(entry.fen)
      lastMoveSquares.value = [entry.from, entry.to]
      syncMapFromChess(chess)
    }
    recalculateAnalysis()
  }
  
  const resetToStartPosition = () => {
    const chess = new Chess()
    baseFen.value = chess.fen()
    moveHistory.value = []
    currentPly.value = 0
    selectedSquare.value = null
    legalTargets.value = []
    lastMoveSquares.value = []
    syncMapFromChess(chess)
    recalculateAnalysis()
  }
  
  const clearBoardCompletely = () => {
    boardMap.value = {}
    selectedSquare.value = null
    legalTargets.value = []
    lastMoveSquares.value = []
    recalculateAnalysis()
  }
  
  const applyFenFromInput = () => {
    const raw = fenInput.value.trim()
    if (!raw) return
    try {
      const chess = new Chess(raw)
      baseFen.value = chess.fen()
      moveHistory.value = []
      currentPly.value = 0
      selectedSquare.value = null
      legalTargets.value = []
      lastMoveSquares.value = []
      syncMapFromChess(chess)
      recalculateAnalysis()
    } catch (e) {
      alert('Невірний формат FEN-рядка. Перевірте правильність запису.')
    }
  }
  
  const copyFen = async () => {
    try {
      await navigator.clipboard.writeText(fenInput.value)
      fenCopied.value = true
      setTimeout(() => {
        fenCopied.value = false
      }, 1500)
    } catch (e) {}
  }
  
  onMounted(() => {
    resetToStartPosition()
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
  </script>
  
  <style scoped>
  .analysis-page {
    color: #ffffff;
    padding: 20px 20px 48px;
  }
  
  .analysis-container {
    max-width: 1180px;
    margin: 0 auto;
  }
  
  .analysis-topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }
  
  .analysis-topbar h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 900;
  }
  
  .analysis-topbar p {
    margin: 4px 0 0;
    font-size: 13.5px;
    color: #989795;
  }
  
  .mode-switcher {
    display: flex;
    background: #1a1917;
    border: 1px solid #312e2b;
    border-radius: 8px;
    padding: 4px;
    gap: 4px;
  }
  
  .mode-btn {
    background: transparent;
    border: none;
    color: #989795;
    padding: 8px 14px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }
  
  .mode-btn.active {
    background: #81b64c;
    color: #ffffff;
  }
  
  /* Основна сітка: Шкала + Дошка + Інспектор */
  .analysis-workspace {
    display: flex;
    align-items: flex-start;
    gap: 18px;
    flex-wrap: wrap;
  }
  
  /* ШКАЛА ОЦІНКИ ПОЗИЦІЇ */
  .eval-bar-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding-top: 26px;
  }
  
  .eval-bar-outer {
    position: relative;
    width: 30px;
    height: 496px;
    background: #1a1917;
    border: 1px solid #45423e;
    border-radius: 6px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  
  .eval-bar-outer.flipped {
    flex-direction: column-reverse;
  }
  
  .eval-bar-black {
    width: 100%;
    background: #181715;
    transition: height 0.35s ease;
    position: relative;
    display: flex;
    justify-content: center;
  }
  
  .eval-bar-white {
    width: 100%;
    background: #f3f4f6;
    transition: height 0.35s ease;
    position: relative;
    display: flex;
    justify-content: center;
  }
  
  .eval-midline {
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    height: 2px;
    background: rgba(129, 182, 76, 0.7);
    pointer-events: none;
  }
  
  .eval-num {
    position: absolute;
    font-size: 10px;
    font-weight: 900;
    letter-spacing: -0.3px;
  }
  
  .eval-num.top {
    top: 6px;
    color: #ffffff;
  }
  
  .eval-num.bottom {
    bottom: 6px;
    color: #181715;
  }
  
  .eval-caption {
    font-size: 12px;
    font-weight: 900;
    color: #d1d5db;
    background: #211f1c;
    border: 1px solid #312e2b;
    padding: 2px 6px;
    border-radius: 5px;
  }
  
  /* ШАХОВА ДОШКА */
  .board-column {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  
  .board-player-strip {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
    font-weight: 700;
    color: #d1d5db;
    padding: 0 4px;
  }
  
  .material-diff {
    background: #312e2b;
    color: #a3e635;
    padding: 1px 7px;
    border-radius: 4px;
    font-size: 11.5px;
  }
  
  .chessboard-grid {
    display: grid;
    grid-template-columns: repeat(8, 62px);
    grid-template-rows: repeat(8, 62px);
    border: 2px solid #3c3a37;
    border-radius: 6px;
    overflow: hidden;
    user-select: none;
  }
  
  .board-square {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  
  .board-square.light {
    background-color: #ebecd0;
  }
  
  .board-square.dark {
    background-color: #739552;
  }
  
  .board-square.selected {
    background-color: #f5f682 !important;
  }
  
  .board-square.last-move {
    background-color: rgba(245, 246, 130, 0.65);
  }
  
  .board-square.king-check {
    background: radial-gradient(circle, #ef4444 25%, #b91c1c 90%) !important;
  }
  
  .board-square.legal-capture::after {
    content: '';
    position: absolute;
    inset: 4px;
    border: 4px solid rgba(0, 0, 0, 0.25);
    border-radius: 50%;
    pointer-events: none;
  }
  
  .move-dot {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.22);
    pointer-events: none;
  }
  
  .coord-rank {
    position: absolute;
    top: 2px;
    left: 3px;
    font-size: 10px;
    font-weight: 800;
  }
  
  .coord-file {
    position: absolute;
    bottom: 1px;
    right: 3px;
    font-size: 10px;
    font-weight: 800;
  }
  
  .board-square.light .coord-rank,
  .board-square.light .coord-file {
    color: #739552;
  }
  
  .board-square.dark .coord-rank,
  .board-square.dark .coord-file {
    color: #ebecd0;
  }
  
  .chess-piece {
    font-size: 44px;
    line-height: 1;
    transition: transform 0.1s;
  }
  
  .board-square:hover .chess-piece {
    transform: scale(1.06);
  }
  
  .piece-white {
    color: #ffffff;
    text-shadow: 0 1px 2px #000000, 0 0 2px #000000;
  }
  
  .piece-black {
    color: #181715;
    text-shadow: 0 1px 1px rgba(255, 255, 255, 0.45);
  }
  
  .board-bottom-controls {
    display: flex;
    gap: 8px;
    margin-top: 4px;
    flex-wrap: wrap;
  }
  
  .ctrl-btn {
    background: #211f1c;
    border: 1px solid #3c3a37;
    color: #e5e7eb;
    padding: 7px 12px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .ctrl-btn:hover {
    background: #312e2b;
    color: #ffffff;
  }
  
  .ctrl-btn.danger:hover {
    border-color: #ef4444;
    color: #fca5a5;
  }
  
  /* ПРАВА ПАНЕЛЬ */
  .right-inspector-panel {
    flex: 1;
    min-width: 310px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 24px;
  }
  
  .inspector-card {
    background: #211f1c;
    border: 1px solid #312e2b;
    border-radius: 10px;
    padding: 14px 16px;
  }
  
  .engine-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  
  .eval-pill {
    padding: 4px 10px;
    border-radius: 6px;
    font-weight: 900;
    font-size: 14px;
  }
  
  .eval-pill.white-adv {
    background: #f3f4f6;
    color: #181715;
  }
  
  .eval-pill.black-adv {
    background: #111111;
    color: #ffffff;
    border: 1px solid #45423e;
  }
  
  .engine-status {
    font-size: 13.5px;
    font-weight: 700;
    color: #d1d5db;
  }
  
  .best-move-row {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #1a1917;
    padding: 8px 12px;
    border-radius: 7px;
    font-size: 13px;
  }
  
  .bm-label {
    color: #989795;
  }
  
  .bm-move {
    color: #81b64c;
    font-size: 14.5px;
  }
  
  .btn-apply-bm {
    margin-left: auto;
    background: #81b64c;
    color: #ffffff;
    border: none;
    padding: 5px 10px;
    border-radius: 5px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }
  
  /* Редактор фігур */
  .editor-box h3,
  .moves-head h3 {
    margin: 0 0 8px;
    font-size: 15px;
    font-weight: 800;
  }
  
  .editor-hint {
    margin: 0 0 12px;
    font-size: 12.5px;
    color: #989795;
    line-height: 1.45;
  }
  
  .palette-group {
    margin-bottom: 10px;
  }
  
  .palette-label {
    display: block;
    font-size: 12px;
    color: #bababa;
    margin-bottom: 5px;
    font-weight: 700;
  }
  
  .palette-row {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 6px;
  }
  
  .palette-piece-btn {
    background: #739552;
    border: 2px solid transparent;
    border-radius: 7px;
    height: 44px;
    font-size: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  
  .palette-piece-btn.active {
    border-color: #facc15;
    box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.35);
  }
  
  .palette-tools-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 10px;
  }
  
  .tool-action-btn {
    background: #1a1917;
    border: 1px solid #3c3a37;
    color: #e5e7eb;
    padding: 8px 10px;
    border-radius: 7px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .tool-action-btn.active {
    border-color: #81b64c;
    background: rgba(129, 182, 76, 0.18);
    color: #ffffff;
  }
  
  .turn-selector-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #2e2c29;
    font-size: 13px;
    font-weight: 700;
  }
  
  .turn-selector-row select {
    background: #1a1917;
    border: 1px solid #3c3a37;
    color: #ffffff;
    padding: 6px 10px;
    border-radius: 6px;
    font-size: 13px;
  }
  
  .editor-warning {
    margin-top: 10px;
    background: rgba(245, 158, 11, 0.16);
    border: 1px solid rgba(245, 158, 11, 0.45);
    color: #fde68a;
    padding: 8px 10px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1.4;
  }
  
  /* Нотація ходів */
  .moves-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  
  .nav-arrows {
    display: flex;
    gap: 4px;
  }
  
  .arrow-btn {
    background: #1a1917;
    border: 1px solid #3c3a37;
    color: #ffffff;
    width: 30px;
    height: 28px;
    border-radius: 5px;
    cursor: pointer;
    font-size: 12px;
  }
  
  .arrow-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  
  .moves-list-scroll {
    max-height: 250px;
    overflow-y: auto;
    background: #1a1917;
    border-radius: 7px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  
  .empty-moves {
    text-align: center;
    color: #989795;
    padding: 28px 12px;
    font-size: 13px;
  }
  
  .move-pair-row {
    display: grid;
    grid-template-columns: 36px 1fr 1fr;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  
  .move-num {
    color: #989795;
    font-weight: 700;
  }
  
  .move-san-btn {
    background: transparent;
    border: none;
    color: #e5e7eb;
    text-align: left;
    padding: 4px 8px;
    border-radius: 4px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .move-san-btn:hover {
    background: #2c2926;
  }
  
  .move-san-btn.active {
    background: #81b64c;
    color: #ffffff;
  }
  
  /* FEN панель */
  .fen-box label {
    display: block;
    font-size: 12px;
    font-weight: 700;
    color: #989795;
    margin-bottom: 6px;
  }
  
  .fen-input-row {
    display: flex;
    gap: 6px;
  }
  
  .fen-input-row input {
    flex: 1;
    background: #1a1917;
    border: 1px solid #3c3a37;
    border-radius: 6px;
    padding: 7px 10px;
    color: #ffffff;
    font-size: 12px;
    font-family: monospace;
  }
  
  .btn-dark-sm {
    background: #312e2b;
    border: 1px solid #45423e;
    color: #ffffff;
    padding: 6px 10px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
  }
  
  @media (max-width: 680px) {
    .chessboard-grid {
      grid-template-columns: repeat(8, 42px);
      grid-template-rows: repeat(8, 42px);
    }
  
    .chess-piece {
      font-size: 30px;
    }
  
    .eval-bar-outer {
      height: 336px;
      width: 24px;
    }
  }
  </style>