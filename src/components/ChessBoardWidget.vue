<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { Chess } from 'chess.js'

const props = defineProps({
  fen: { type: String, required: true },
  orientation: { type: String, default: 'w' }, // 'w' | 'b'
  interactive: { type: Boolean, default: true },
  allowedColor: { type: String, default: 'both' }, // 'w' | 'b' | 'both' | 'none'
  lastMove: { type: Array, default: () => [] }, // ['e2', 'e4']
  hintMove: { type: Array, default: () => [] }, // ['g1', 'f3']
  editorMode: { type: Boolean, default: false },
  editorTool: { type: String, default: 'w_q' },
  soundEnabled: { type: Boolean, default: true },
  lightColor: { type: String, default: '#ebecd0' },
  darkColor: { type: String, default: '#739552' },
  pieceStyle: { type: String, default: 'neo' }, // 'neo' | 'wood' | 'classic' | 'alpha'
  showCoordinates: { type: String, default: 'inside' }, // 'inside' | 'none'
  moveMethod: { type: String, default: 'both' }, // 'both' | 'click' | 'drag'
  highlightLastMove: { type: Boolean, default: true },
  showLegalMoves: { type: Boolean, default: true }
})

const emit = defineEmits(['move', 'editor-action', 'editor-right-click'])

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']

// Відтворення твоїх 5 звуків із /sounds/
const audioCache = {}
const playSoundFile = (fileName) => {
  if (!props.soundEnabled) return
  try {
    const url = `/sounds/${encodeURIComponent(fileName)}`
    if (!audioCache[url]) {
      audioCache[url] = new Audio(url)
    }
    const snd = audioCache[url]
    snd.currentTime = 0
    snd.play().catch(() => {})
  } catch (e) {}
}

const playMoveFeedbackSound = (moveObj, resultingFen) => {
  if (!props.soundEnabled || !moveObj) return
  try {
    const checkChess = new Chess(resultingFen)
    if (checkChess.isCheckmate()) {
      const finalPiece = moveObj.promotion || moveObj.piece
      if (finalPiece === 'r') {
        playSoundFile('Звук коли турою ставиться мат.mp3')
      } else {
        playSoundFile('Звук мату.mp3')
      }
      return
    }
    if (checkChess.inCheck()) {
      playSoundFile('Звук шаху.mp3')
      return
    }
  } catch (e) {}

  if (moveObj.captured || moveObj.flags?.includes('c') || moveObj.flags?.includes('e')) {
    playSoundFile('Звук биття фігури.mp3')
  } else {
    playSoundFile('Звук ходу.mp3')
  }
}

defineExpose({ playMoveFeedbackSound, playSoundFile })

// Кольори заливки фігур (Neo / Дерево / Класика / Альфа)
const getPieceColors = (color) => {
  if (props.pieceStyle === 'wood') {
    return color === 'w'
      ? { fill: '#f3d9b1', shade: '#d4ab74', stroke: '#3d2210', accent: '#3d2210' }
      : { fill: '#6b3e21', shade: '#4a2914', stroke: '#1f1007', accent: '#d4ab74' }
  }
  if (props.pieceStyle === 'alpha') {
    return color === 'w'
      ? { fill: '#ffffff', shade: '#e5e7eb', stroke: '#111827', accent: '#111827' }
      : { fill: '#262626', shade: '#171717', stroke: '#000000', accent: '#f3f4f6' }
  }
  return color === 'w'
    ? { fill: '#f8f8f6', shade: '#d8d8d4', stroke: '#232220', accent: '#232220' }
    : { fill: '#4e4d4b', shade: '#333230', stroke: '#141413', accent: '#d4d3d0' }
}

// Парсинг дошки з FEN
const boardState = computed(() => {
  const map = {}
  let turn = 'w'
  let inCheck = false

  try {
    const ch = new Chess(props.fen)
    turn = ch.turn()
    inCheck = ch.inCheck()
    const b = ch.board()
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = b[r][c]
        if (cell) {
          map[cell.square] = { type: cell.type, color: cell.color }
        }
      }
    }
  } catch (e) {
    const parts = (props.fen || '').split(' ')
    const rows = (parts[0] || '').split('/')
    turn = parts[1] === 'b' ? 'b' : 'w'
    rows.forEach((rowStr, rIdx) => {
      if (rIdx > 7) return
      let col = 0
      for (const ch of rowStr) {
        if (/[1-8]/.test(ch)) {
          col += Number(ch)
        } else if (col < 8) {
          const sq = FILES[col] + RANKS[rIdx]
          map[sq] = {
            type: ch.toLowerCase(),
            color: ch === ch.toUpperCase() ? 'w' : 'b'
          }
          col++
        }
      }
    })
  }

  return { map, turn, inCheck }
})

const checkedKingSquare = computed(() => {
  if (!boardState.value.inCheck) return null
  const t = boardState.value.turn
  for (const [sq, p] of Object.entries(boardState.value.map)) {
    if (p.color === t && p.type === 'k') return sq
  }
  return null
})

const isFlipped = computed(() => props.orientation === 'b')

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
        piece: boardState.value.map[sq] || null,
        showRank: props.showCoordinates === 'inside' && fIdx === 0,
        rankLabel: rank,
        showFile: props.showCoordinates === 'inside' && rIdx === 7,
        fileLabel: file,
        colIdx: fIdx,
        rowIdx: rIdx
      })
    }
  }
  return list
})

const selectedSquare = ref(null)
const legalMovesList = ref([])
const pendingPromotion = ref(null)

// Стан перетягування (Drag & Drop)
const boardEl = ref(null)
const dragging = ref(null)
let pointerMoved = false

const canControlPiece = (piece) => {
  if (!props.interactive || props.editorMode || !piece) return false
  if (props.allowedColor === 'none') return false
  if (props.allowedColor !== 'both' && piece.color !== props.allowedColor) return false
  return piece.color === boardState.value.turn
}

const computeLegalMovesFor = (sq) => {
  try {
    const ch = new Chess(props.fen)
    return ch.moves({ square: sq, verbose: true })
  } catch (e) {
    return []
  }
}

const legalTargetSquares = computed(() => legalMovesList.value.map((m) => m.to))

const triggerPromotionOrMove = (fromSq, toSq) => {
  const matching = legalMovesList.value.filter((m) => m.from === fromSq && m.to === toSq)
  if (matching.length === 0) return false

  const isPromo = matching.some((m) => m.promotion)
  if (isPromo) {
    const piece = boardState.value.map[fromSq]
    const targetCell = renderedSquares.value.find((c) => c.sq === toSq)
    pendingPromotion.value = {
      from: fromSq,
      to: toSq,
      color: piece?.color || 'w',
      colIdx: targetCell ? targetCell.colIdx : 0,
      isBottom: targetCell ? targetCell.rowIdx >= 4 : false
    }
    selectedSquare.value = null
    legalMovesList.value = []
    return true
  }

  selectedSquare.value = null
  legalMovesList.value = []
  emit('move', { from: fromSq, to: toSq })
  return true
}

const selectPromotionPiece = (promoType) => {
  if (!pendingPromotion.value) return
  const { from, to } = pendingPromotion.value
  pendingPromotion.value = null
  emit('move', { from, to, promotion: promoType })
}

const cancelPromotion = () => {
  pendingPromotion.value = null
}

const onSquarePointerDown = (e, cell) => {
  if (e.button !== 0) return
  if (pendingPromotion.value) {
    pendingPromotion.value = null
    return
  }

  if (props.editorMode) {
    emit('editor-action', cell.sq)
    return
  }

  if (!props.interactive) return

  // Клік по доступній клітинці для ходу
  if (
    props.moveMethod !== 'drag' &&
    selectedSquare.value &&
    legalTargetSquares.value.includes(cell.sq)
  ) {
    triggerPromotionOrMove(selectedSquare.value, cell.sq)
    return
  }

  // Вибір фігури та запуск перетягування
  if (cell.piece && canControlPiece(cell.piece)) {
    selectedSquare.value = cell.sq
    legalMovesList.value = computeLegalMovesFor(cell.sq)

    if (props.moveMethod === 'click') return

    const rect = boardEl.value?.getBoundingClientRect()
    const sqSize = rect ? rect.width / 8 : 64
    pointerMoved = false

    dragging.value = {
      from: cell.sq,
      piece: cell.piece,
      x: e.clientX,
      y: e.clientY,
      size: sqSize
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
  } else {
    selectedSquare.value = null
    legalMovesList.value = []
  }
}

const onWindowPointerMove = (e) => {
  if (!dragging.value) return
  if (Math.abs(e.clientX - dragging.value.x) > 4 || Math.abs(e.clientY - dragging.value.y) > 4) {
    pointerMoved = true
  }
  dragging.value.x = e.clientX
  dragging.value.y = e.clientY
}

const onWindowPointerUp = (e) => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)

  if (!dragging.value) return
  const fromSq = dragging.value.from
  dragging.value = null

  if (!pointerMoved) return

  if (boardEl.value) {
    const rect = boardEl.value.getBoundingClientRect()
    const relX = e.clientX - rect.left
    const relY = e.clientY - rect.top
    if (relX >= 0 && relX <= rect.width && relY >= 0 && relY <= rect.height) {
      const col = Math.floor((relX / rect.width) * 8)
      const row = Math.floor((relY / rect.height) * 8)
      const targetCell = renderedSquares.value[row * 8 + col]
      if (targetCell && targetCell.sq !== fromSq) {
        triggerPromotionOrMove(fromSq, targetCell.sq)
      }
    }
  }
}

onUnmounted(() => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
})
</script>

<template>
  <div class="neo-board-shell">
    <div ref="boardEl" class="neo-board-grid">
      <div
        v-for="cell in renderedSquares"
        :key="cell.sq"
        class="neo-sq"
        :style="{ backgroundColor: cell.isLight ? lightColor : darkColor }"
        :class="{
          selected: selectedSquare === cell.sq,
          'last-move': highlightLastMove && lastMove.includes(cell.sq),
          'hint-move': hintMove.includes(cell.sq),
          'king-check': checkedKingSquare === cell.sq
        }"
        @pointerdown="onSquarePointerDown($event, cell)"
        @contextmenu.prevent="emit('editor-right-click', cell.sq)"
      >
        <span
          v-if="cell.showRank"
          class="coord-rank"
          :style="{ color: cell.isLight ? darkColor : lightColor }"
        >
          {{ cell.rankLabel }}
        </span>
        <span
          v-if="cell.showFile"
          class="coord-file"
          :style="{ color: cell.isLight ? darkColor : lightColor }"
        >
          {{ cell.fileLabel }}
        </span>

        <span
          v-if="showLegalMoves && legalTargetSquares.includes(cell.sq) && !cell.piece"
          class="legal-dot"
        ></span>
        <span
          v-if="showLegalMoves && legalTargetSquares.includes(cell.sq) && cell.piece"
          class="legal-ring"
        ></span>

        <!-- ВЕКТОРНІ ФІГУРИ СТИЛЮ NEO (CHESS.COM) -->
        <div
          v-if="cell.piece && !(dragging && dragging.from === cell.sq && pointerMoved)"
          class="neo-piece"
          :class="{ draggable: canControlPiece(cell.piece) || editorMode }"
        >
          <svg viewBox="0 0 45 45" class="neo-svg">
            <!-- ПІШАК -->
            <g
              v-if="cell.piece.type === 'p'"
              :fill="getPieceColors(cell.piece.color).fill"
              :stroke="getPieceColors(cell.piece.color).stroke"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z" />
              <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 23.5,9.2 C 25.8,9.8 27.4,12 27.4,14.5 C 27.4,16.4 26.3,18.1 24.7,19 C 26.8,20.4 28.1,22.8 28.1,25.5 C 28.1,27.4 27.3,29 26.1,30.2 C 29.7,31.7 32.1,35 32.3,38.8 L 26,38.8 C 25.8,34.5 24.5,24 23.5,9.2 z" />
              <path fill="none" d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z" />
            </g>

            <!-- ТУРА -->
            <g
              v-else-if="cell.piece.type === 'r'"
              :fill="getPieceColors(cell.piece.color).fill"
              :stroke="getPieceColors(cell.piece.color).stroke"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14 L 31,17 L 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5 L 14,17 z" />
              <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 26,17.5 L 30.2,17.5 L 30.2,29 L 26,29 z" />
              <path fill="none" d="M 11,14 L 34,14 M 14,17 L 31,17 M 14,29.5 L 31,29.5" />
            </g>

            <!-- КІНЬ -->
            <g
              v-else-if="cell.piece.type === 'n'"
              :fill="getPieceColors(cell.piece.color).fill"
              :stroke="getPieceColors(cell.piece.color).stroke"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
              <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
              <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 27,12 C 33.5,15.5 37,22.5 37.2,38.2 L 31.5,38.2 C 31.5,24 28.5,16.5 24,12.5 z" />
              <circle cx="15" cy="14.5" r="1.1" :fill="getPieceColors(cell.piece.color).accent" stroke="none" />
              <path d="M 9.5,25.5 A 0.5,1.5 30 1 1 8.5,25.5 A 0.5,1.5 30 1 1 9.5,25.5 z" :fill="getPieceColors(cell.piece.color).accent" stroke="none" />
            </g>

            <!-- СЛОН -->
            <g
              v-else-if="cell.piece.type === 'b'"
              :fill="getPieceColors(cell.piece.color).fill"
              :stroke="getPieceColors(cell.piece.color).stroke"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 z" />
              <path d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 z" />
              <circle cx="22.5" cy="8" r="2.5" />
              <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 23.5,11.5 C 31,15 31.5,23.5 26.8,25.5 C 26.8,25.5 29.2,27 29.2,29.5 L 24.5,29.5 C 24.5,22 24.2,16 23.5,11.5 z" />
              <path fill="none" :stroke="getPieceColors(cell.piece.color).accent" d="M 17.5,26 L 27.5,26 M 15,30 L 30,30 M 22.5,15.5 L 22.5,20.5 M 20,18 L 25,18" />
            </g>

            <!-- ФЕРЗЬ -->
            <g
              v-else-if="cell.piece.type === 'q'"
              :fill="getPieceColors(cell.piece.color).fill"
              :stroke="getPieceColors(cell.piece.color).stroke"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <circle cx="6" cy="12" r="2.2" />
              <circle cx="14" cy="9" r="2.2" />
              <circle cx="22.5" cy="8" r="2.2" />
              <circle cx="31" cy="9" r="2.2" />
              <circle cx="39" cy="12" r="2.2" />
              <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
              <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
              <path fill="none" :stroke="getPieceColors(cell.piece.color).accent" d="M 11.5,30 C 15,29 30,29 33.5,30 M 12,33.5 C 18,32.5 27,32.5 33,33.5" />
            </g>

            <!-- КОРОЛЬ -->
            <g
              v-else-if="cell.piece.type === 'k'"
              :fill="getPieceColors(cell.piece.color).fill"
              :stroke="getPieceColors(cell.piece.color).stroke"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M 22.5,11.63 L 22.5,6 M 20,8 L 25,8" fill="none" />
              <path d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25" />
              <path d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z" />
              <path fill="none" :stroke="getPieceColors(cell.piece.color).accent" d="M 11.5,30 C 17,27 27,27 32.5,30 M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5 M 11.5,37 C 17,34 27,34 32.5,37" />
            </g>
          </svg>
        </div>
      </div>

      <!-- МЕНЮ ВИБОРУ ФІГУРИ ПРИ ПЕРЕТВОРЕННІ ПІШАКА -->
      <div v-if="pendingPromotion" class="promotion-backdrop" @click="cancelPromotion">
        <div
          class="promotion-column-card"
          :class="{ 'from-bottom': pendingPromotion.isBottom }"
          :style="{ left: `${pendingPromotion.colIdx * 12.5}%` }"
          @click.stop
        >
          <button
            v-for="pType in ['q', 'n', 'r', 'b']"
            :key="pType"
            type="button"
            class="promo-choice-btn"
            @click="selectPromotionPiece(pType)"
          >
            <svg viewBox="0 0 45 45" class="promo-svg-icon">
              <g
                v-if="pType === 'q'"
                :fill="getPieceColors(pendingPromotion.color).fill"
                :stroke="getPieceColors(pendingPromotion.color).stroke"
                stroke-width="1.6"
              >
                <circle cx="6" cy="12" r="2.2" /><circle cx="14" cy="9" r="2.2" /><circle cx="22.5" cy="8" r="2.2" /><circle cx="31" cy="9" r="2.2" /><circle cx="39" cy="12" r="2.2" />
                <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
                <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
              </g>
              <g
                v-else-if="pType === 'n'"
                :fill="getPieceColors(pendingPromotion.color).fill"
                :stroke="getPieceColors(pendingPromotion.color).stroke"
                stroke-width="1.6"
              >
                <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
                <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
              </g>
              <g
                v-else-if="pType === 'r'"
                :fill="getPieceColors(pendingPromotion.color).fill"
                :stroke="getPieceColors(pendingPromotion.color).stroke"
                stroke-width="1.6"
              >
                <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14 L 31,17 L 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5 L 14,17 z" />
              </g>
              <g
                v-else-if="pType === 'b'"
                :fill="getPieceColors(pendingPromotion.color).fill"
                :stroke="getPieceColors(pendingPromotion.color).stroke"
                stroke-width="1.6"
              >
                <path d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 z" />
                <path d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 z" />
                <circle cx="22.5" cy="8" r="2.5" />
              </g>
            </svg>
          </button>
          <button type="button" class="promo-cancel-btn" @click="cancelPromotion">✕</button>
        </div>
      </div>
    </div>

    <!-- Фігура під курсором при Drag & Drop -->
    <div
      v-if="dragging && pointerMoved"
      class="drag-ghost-piece"
      :style="{
        left: `${dragging.x - dragging.size / 2}px`,
        top: `${dragging.y - dragging.size / 2}px`,
        width: `${dragging.size}px`,
        height: `${dragging.size}px`
      }"
    >
      <span
        class="ghost-glyph"
        :class="dragging.piece.color === 'w' ? 'w-glyph' : 'b-glyph'"
      >
        {{
          dragging.piece.color === 'w'
            ? { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' }[dragging.piece.type]
            : { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }[dragging.piece.type]
        }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.neo-board-shell {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  user-select: none;
  touch-action: none;
}

.neo-board-grid {
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
}

.neo-sq {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.neo-sq.last-move::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 246, 130, 0.65);
  pointer-events: none;
}

.neo-sq.selected::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 246, 130, 0.82);
  pointer-events: none;
}

.neo-sq.hint-move::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(129, 182, 76, 0.65);
  pointer-events: none;
}

.neo-sq.king-check {
  background: radial-gradient(circle, #ff3b3b 25%, #c91818 78%, #739552 100%) !important;
}

.coord-rank {
  position: absolute;
  top: 3px;
  left: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.coord-file {
  position: absolute;
  bottom: 2px;
  right: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.legal-dot {
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.22);
  z-index: 3;
  pointer-events: none;
}

.legal-ring {
  position: absolute;
  inset: 6%;
  border: 5px solid rgba(0, 0, 0, 0.22);
  border-radius: 50%;
  z-index: 3;
  pointer-events: none;
}

.neo-piece {
  width: 88%;
  height: 88%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4;
  pointer-events: none;
}

.neo-piece.draggable {
  cursor: grab;
}

.neo-svg {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
}

.promotion-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 25;
}

.promotion-column-card {
  position: absolute;
  top: 0;
  width: 12.5%;
  background: #ffffff;
  border-radius: 6px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  z-index: 30;
}

.promotion-column-card.from-bottom {
  top: auto;
  bottom: 0;
  flex-direction: column-reverse;
}

.promo-choice-btn {
  aspect-ratio: 1 / 1;
  background: #ffffff;
  border: none;
  border-bottom: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 4px;
}

.promo-choice-btn:hover {
  background: #f3f4f6;
}

.promo-svg-icon {
  width: 100%;
  height: 100%;
}

.promo-cancel-btn {
  background: #f3f4f6;
  border: none;
  color: #6b7280;
  font-size: 13px;
  font-weight: 800;
  padding: 6px 0;
  cursor: pointer;
}

.promo-cancel-btn:hover {
  background: #e5e7eb;
  color: #111827;
}

.drag-ghost-piece {
  position: fixed;
  z-index: 9999;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: scale(1.12);
}

.ghost-glyph {
  font-size: 48px;
  line-height: 1;
}

.w-glyph {
  color: #ffffff;
  text-shadow: 0 2px 4px #000000, 0 0 2px #000000;
}

.b-glyph {
  color: #181715;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.6);
}
</style>