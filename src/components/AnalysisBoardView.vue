<template>
    <section class="analysis-page">
      <div class="analysis-container">
        <!-- Верхній заголовок -->
        <div class="analysis-topbar">
          <div>
            <h1>🔍 Аналіз партій та позицій</h1>
            <p>Перетягуйте або клікайте фігури, досліджуйте варіанти та оцінюйте позицію</p>
          </div>
  
          <div class="topbar-right-controls">
            <button
              type="button"
              class="sound-toggle-btn"
              :title="soundEnabled ? 'Вимкнути звук' : 'Увімкнути звук'"
              @click="soundEnabled = !soundEnabled"
            >
              {{ soundEnabled ? '🔊 Звук увімк.' : '🔇 Без звуку' }}
            </button>
  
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
        </div>
  
        <!-- Основна робоча зона: Шкала + Дошка + Права панель -->
        <div class="analysis-workspace">
          <!-- ШКАЛА ОЦІНКИ ПОЗИЦІЇ -->
          <div class="eval-bar-wrapper" :title="`Оцінка позиції: ${evalDisplayText}`">
            <div class="eval-bar-outer" :class="{ flipped: isFlipped }">
              <div class="eval-bar-black" :style="{ height: `${blackBarPercent}%` }">
                <span v-if="evalScore < 0" class="eval-num top">{{ evalDisplayText }}</span>
              </div>
              <div class="eval-bar-white" :style="{ height: `${whiteBarPercent}%` }">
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
  
            <ChessBoardWidget
              ref="boardWidgetRef"
              :fen="fenInput"
              :orientation="isFlipped ? 'b' : 'w'"
              :interactive="true"
              :allowed-color="'both'"
              :last-move="lastMoveSquares"
              :editor-mode="boardMode === 'editor'"
              :editor-tool="editorTool"
              :sound-enabled="soundEnabled"
              @move="handleBoardMove"
              @editor-action="handleEditorSquareClick"
              @editor-right-click="handleRightClickSquare"
            />
  
            <div class="board-player-strip">
              <span>{{ isFlipped ? '♚ Чорні' : '♔ Білі' }}</span>
              <span class="material-diff" v-if="bottomMaterialAdvantage > 0">
                +{{ bottomMaterialAdvantage }}
              </span>
            </div>
  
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
                Оберіть фігуру нижче та натисніть на клітинку дошки. Повторний клік або правий клік видаляє фігуру.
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
  
            <!-- ПАНЕЛЬ ІСТОРІЇ ХОДІВ -->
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
                  Перетягніть фігуру на дошці або завантажте FEN-позицію нижче.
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
                <input v-model="fenInput" type="text" placeholder="Вставте FEN-рядок..." />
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
  import ChessBoardWidget from './ChessBoardWidget.vue'
  
  const PIECE_SYMBOLS = {
    wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
    bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
  }
  
  const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
  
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
  
  const boardWidgetRef = ref(null)
  const soundEnabled = ref(true)
  const boardMap = ref({})
  const turnColor = ref('w')
  const isFlipped = ref(false)
  const boardMode = ref('play')
  const editorTool = ref('w_q')
  const editorMoveFrom = ref(null)
  const lastMoveSquares = ref([])
  
  const baseFen = ref(new Chess().fen())
  const moveHistory = ref([])
  const currentPly = ref(0)
  
  const evalScore = ref(0.2)
  const mateInMoves = ref(null)
  const bestMoveSuggestion = ref(null)
  const positionStatusText = ref('Рівна позиція')
  const editorValidationWarning = ref('')
  
  const fenInput = ref(new Chess().fen())
  const fenCopied = ref(false)
  
  const syncMapFromChess = (chessInstance) => {
    const map = {}
    const b = chessInstance.board()
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c]
        if (cell) map[cell.square] = { type: cell.type, color: cell.color }
      }
    }
    boardMap.value = map
    turnColor.value = chessInstance.turn()
    fenInput.value = chessInstance.fen()
  }
  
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
  
        if (cell.color === 'w') totalCp += baseVal + posBonus
        else totalCp -= baseVal + posBonus
      }
    }
  
    totalCp += chessInstance.turn() === 'w' ? 15 : -15
    return totalCp
  }
  
  const findBestMoveAndEval = (chessInstance) => {
    const moves = chessInstance.moves({ verbose: true })
    if (moves.length === 0) {
      return { cp: evaluateChessPosition(chessInstance), bestMove: null }
    }
  
    const isWhiteTurn = chessInstance.turn() === 'w'
    let bestMove = moves[0]
    let bestVal = isWhiteTurn ? -Infinity : Infinity
  
    moves.sort((a, b) => (b.captured ? 10 : 0) - (a.captured ? 10 : 0))
  
    for (const m of moves) {
      chessInstance.move(m)
      if (chessInstance.isCheckmate()) {
        chessInstance.undo()
        return { cp: isWhiteTurn ? 99999 : -99999, bestMove: m }
      }
  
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
  
    return { cp: bestVal, bestMove }
  }
  
  const buildFenFromEditorMap = () => {
    const rows = []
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
          rowStr += p.color === 'w' ? p.type.toUpperCase() : p.type.toLowerCase()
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
  
    const pieces = Object.values(boardMap.value)
    const whiteKings = pieces.filter((p) => p.color === 'w' && p.type === 'k').length
    const blackKings = pieces.filter((p) => p.color === 'b' && p.type === 'k').length
  
    if (whiteKings !== 1 || blackKings !== 1) {
      editorValidationWarning.value =
        'Для коректної оцінки та ходів на дошці має бути рівно один білий і один чорний король.'
      bestMoveSuggestion.value = null
      mateInMoves.value = null
      positionStatusText.value = 'Неповна позиція'
  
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
  
        if (chess.isDraw() || chess.isStalemate()) positionStatusText.value = 'Нічия'
        else if (Math.abs(pawns) < 0.4) positionStatusText.value = 'Рівна позиція'
        else if (pawns >= 3.0) positionStatusText.value = 'Вирішальна перевага білих'
        else if (pawns > 0) positionStatusText.value = 'Перевага білих'
        else if (pawns <= -3.0) positionStatusText.value = 'Вирішальна перевага чорних'
        else positionStatusText.value = 'Перевага чорних'
      }
    } catch (e) {
      editorValidationWarning.value = 'Некоректна позиція (перевірте, чи не перебуває король під неможливим шахом).'
      bestMoveSuggestion.value = null
    }
  }
  
  const evalDisplayText = computed(() => {
    if (mateInMoves.value !== null) {
      return mateInMoves.value > 0 ? `M${mateInMoves.value}` : `-M${Math.abs(mateInMoves.value)}`
    }
    const val = evalScore.value
    if (Math.abs(val) < 0.05) return '0.0'
    return val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)
  })
  
  const whiteBarPercent = computed(() => {
    if (mateInMoves.value !== null) return mateInMoves.value > 0 ? 96 : 4
    const clamped = Math.max(-10, Math.min(10, evalScore.value))
    return Math.round(50 + 46 * (2 / (1 + Math.exp(-0.45 * clamped)) - 1))
  })
  
  const blackBarPercent = computed(() => 100 - whiteBarPercent.value)
  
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
  
  const switchMode = (newMode) => {
    if (boardMode.value === newMode) return
    editorMoveFrom.value = null
  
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
  
  const handleBoardMove = ({ from, to, promotion }) => {
    const chess = new Chess(fenInput.value)
    const moveObj = chess.move({
      from,
      to,
      promotion: promotion || 'q'
    })
    if (!moveObj) return
  
    const nextFen = chess.fen()
    const sliced = moveHistory.value.slice(0, currentPly.value)
    sliced.push({
      san: moveObj.san,
      from: moveObj.from,
      to: moveObj.to,
      fen: nextFen
    })
    moveHistory.value = sliced
    currentPly.value = sliced.length
    lastMoveSquares.value = [moveObj.from, moveObj.to]
  
    syncMapFromChess(chess)
    recalculateAnalysis()
    boardWidgetRef.value?.playMoveFeedbackSound(moveObj, nextFen)
  }
  
  const handleEditorSquareClick = (sq) => {
    const nextMap = { ...boardMap.value }
  
    if (editorTool.value === 'eraser') {
      delete nextMap[sq]
      boardMap.value = nextMap
      recalculateAnalysis()
      return
    }
  
    if (editorTool.value === 'move') {
      if (!editorMoveFrom.value) {
        if (nextMap[sq]) editorMoveFrom.value = sq
      } else {
        if (editorMoveFrom.value !== sq && nextMap[editorMoveFrom.value]) {
          nextMap[sq] = nextMap[editorMoveFrom.value]
          delete nextMap[editorMoveFrom.value]
          boardMap.value = nextMap
          recalculateAnalysis()
        }
        editorMoveFrom.value = null
      }
      return
    }
  
    const [color, type] = editorTool.value.split('_')
    const existing = nextMap[sq]
    if (existing && existing.color === color && existing.type === type) {
      delete nextMap[sq]
    } else {
      nextMap[sq] = { color, type }
    }
    boardMap.value = nextMap
    recalculateAnalysis()
  }
  
  const handleRightClickSquare = (sq) => {
    if (boardMode.value !== 'editor') return
    if (boardMap.value[sq]) {
      const nextMap = { ...boardMap.value }
      delete nextMap[sq]
      boardMap.value = nextMap
      recalculateAnalysis()
    }
  }
  
  const playBestMove = () => {
    if (!bestMoveSuggestion.value || boardMode.value !== 'play') return
    handleBoardMove({
      from: bestMoveSuggestion.value.from,
      to: bestMoveSuggestion.value.to,
      promotion: bestMoveSuggestion.value.promotion || 'q'
    })
  }
  
  const jumpToPly = (plyIndex) => {
    if (plyIndex < 0 || plyIndex > moveHistory.value.length) return
    currentPly.value = plyIndex
  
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
    lastMoveSquares.value = []
    syncMapFromChess(chess)
    recalculateAnalysis()
  }
  
  const clearBoardCompletely = () => {
    boardMap.value = {}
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
  
  .topbar-right-controls {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  
  .sound-toggle-btn {
    background: #211f1c;
    border: 1px solid #3c3a37;
    color: #e5e7eb;
    padding: 8px 12px;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .sound-toggle-btn:hover {
    border-color: #81b64c;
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
  }
  
  .mode-btn.active {
    background: #81b64c;
    color: #ffffff;
  }
  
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
    height: 500px;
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
  
  .board-column {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 500px;
    max-width: 100%;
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
  
  .piece-white {
    color: #ffffff;
    text-shadow: 0 1px 2px #000000;
  }
  
  .piece-black {
    color: #181715;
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
  }
  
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
    .eval-bar-outer {
      height: 340px;
      width: 24px;
    }
  }
  </style>