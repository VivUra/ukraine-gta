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
  freeMode: { type: Boolean, default: false },
  customLegalMoves: { type: Array, default: () => [] },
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

// Відтворення 5 звуків із public/sounds/
const playSoundFile = (fileName) => {
  if (!props.soundEnabled) return
  try {
    const snd = new Audio(`/sounds/${fileName}`)
    snd.volume = 1
    snd.play().catch((err) => {
      console.warn('Не вдалося відтворити звук:', fileName, err)
    })
  } catch (e) {}
}

const playMoveFeedbackSound = (moveObj, resultingFen) => {
  if (!props.soundEnabled || !moveObj) return
  try {
    const checkChess = new Chess(resultingFen)
    if (checkChess.isCheckmate()) {
      const finalPiece = moveObj.promotion || moveObj.piece
      if (finalPiece === 'r') {
        playSoundFile('rook_checkmate.mp3')
      } else {
        playSoundFile('checkmate.mp3')
      }
      return
    }
    if (checkChess.inCheck()) {
      playSoundFile('check.mp3')
      return
    }
  } catch (e) {}

  if (moveObj.captured || moveObj.flags?.includes('c') || moveObj.flags?.includes('e')) {
    playSoundFile('capture.mp3')
  } else {
    playSoundFile('move.mp3')
  }
}

defineExpose({ playMoveFeedbackSound, playSoundFile })

// Оригінальні набори фігур Chess.com (Neo, Wood, Classic, Alpha)
const CHESSCOM_THEME_MAP = {
  neo: 'neo',
  wood: 'wood',
  classic: 'classic',
  alpha: 'alpha'
}

const getPieceImageUrl = (color, type) => {
  const theme = CHESSCOM_THEME_MAP[props.pieceStyle] || 'neo'
  return `https://images.chesscomfiles.com/chess-themes/pieces/${theme}/150/${color}${type}.png`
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

// Стан перетягування (Drag & Drop по всій дошці)
const boardEl = ref(null)
const dragging = ref(null)
const hoverSquare = ref(null)

const canControlPiece = (piece) => {
  if (!props.interactive || props.editorMode || !piece) return false
  if (props.allowedColor === 'none') return false
  if (props.allowedColor !== 'both' && piece.color !== props.allowedColor) return false
  if (props.freeMode) return true
  return piece.color === boardState.value.turn
}

const computeLegalMovesFor = (sq) => {
  if (props.freeMode) {
    if (props.customLegalMoves.length > 0) {
      return props.customLegalMoves.map((to) => ({ from: sq, to }))
    }
    return []
  }
  try {
    const ch = new Chess(props.fen)
    return ch.moves({ square: sq, verbose: true })
  } catch (e) {
    return []
  }
}

const legalTargetSquares = computed(() => legalMovesList.value.map((m) => m.to))

const getSquareFromCoords = (clientX, clientY) => {
  if (!boardEl.value) return null
  const rect = boardEl.value.getBoundingClientRect()
  const relX = clientX - rect.left
  const relY = clientY - rect.top
  if (relX < 0 || relX > rect.width || relY < 0 || relY > rect.height) return null
  const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)))
  const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)))
  return renderedSquares.value[row * 8 + col] || null
}

const triggerPromotionOrMove = (fromSq, toSq) => {
  if (props.freeMode) {
    selectedSquare.value = null
    legalMovesList.value = []
    emit('move', { from: fromSq, to: toSq })
    return true
  }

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

const onBoardPointerDown = (e) => {
  if (e.button !== 0) return
  if (pendingPromotion.value) {
    pendingPromotion.value = null
    return
  }

  const cell = getSquareFromCoords(e.clientX, e.clientY)
  if (!cell) return

  if (props.editorMode) {
    emit('editor-action', cell.sq)
    return
  }

  if (!props.interactive) return

  // Якщо вже вибрана фігура і клікнули на доступну клітинку для ходу
  if (
    props.moveMethod !== 'drag' &&
    selectedSquare.value &&
    (props.freeMode ? cell.sq !== selectedSquare.value : legalTargetSquares.value.includes(cell.sq))
  ) {
    triggerPromotionOrMove(selectedSquare.value, cell.sq)
    return
  }

  // Підхоплюємо фігуру і запускаємо вільне перетягування по всій дошці
  if (cell.piece && canControlPiece(cell.piece)) {
    selectedSquare.value = cell.sq
    legalMovesList.value = computeLegalMovesFor(cell.sq)

    if (props.moveMethod === 'click') return

    const rect = boardEl.value?.getBoundingClientRect()
    const sqSize = rect ? rect.width / 8 : 68

    dragging.value = {
      from: cell.sq,
      piece: cell.piece,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      size: sqSize,
      isDragging: true
    }
    hoverSquare.value = cell.sq

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
  } else {
    selectedSquare.value = null
    legalMovesList.value = []
  }
}

const onWindowPointerMove = (e) => {
  if (!dragging.value) return
  dragging.value.x = e.clientX
  dragging.value.y = e.clientY

  const hovered = getSquareFromCoords(e.clientX, e.clientY)
  hoverSquare.value = hovered ? hovered.sq : null
}

const onWindowPointerUp = (e) => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)

  if (!dragging.value) return
  const { from, startX, startY } = dragging.value
  dragging.value = null
  hoverSquare.value = null

  const movedDist = Math.hypot(e.clientX - startX, e.clientY - startY)
  // Якщо це був просто клік без зсуву — залишаємо фігуру виділеною для ходу кліком
  if (movedDist < 5) return

  const targetCell = getSquareFromCoords(e.clientX, e.clientY)
  if (targetCell && targetCell.sq !== from) {
    triggerPromotionOrMove(from, targetCell.sq)
  }
}

onUnmounted(() => {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
})
</script>

<template>
  <div class="neo-board-shell" :class="{ 'is-grabbing': Boolean(dragging) }">
    <div
      ref="boardEl"
      class="neo-board-grid"
      @pointerdown="onBoardPointerDown"
      @contextmenu.prevent="emit('editor-right-click', hoverSquare)"
    >
      <div
        v-for="cell in renderedSquares"
        :key="cell.sq"
        class="neo-sq"
        :style="{ backgroundColor: cell.isLight ? lightColor : darkColor }"
        :class="{
          selected: selectedSquare === cell.sq,
          'last-move': highlightLastMove && lastMove.includes(cell.sq),
          'hint-move': hintMove.includes(cell.sq),
          'king-check': checkedKingSquare === cell.sq,
          'drag-over': dragging && hoverSquare === cell.sq && hoverSquare !== dragging.from
        }"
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

        <!-- ОРИГІНАЛЬНІ ФІГУРИ CHESS.COM (NEO / WOOD / CLASSIC / ALPHA) -->
        <div
          v-if="cell.piece"
          class="neo-piece"
          :class="{
            draggable: canControlPiece(cell.piece) || editorMode,
            'origin-faded': dragging && dragging.from === cell.sq
          }"
        >
          <img
            :src="getPieceImageUrl(cell.piece.color, cell.piece.type)"
            :alt="`${cell.piece.color}${cell.piece.type}`"
            class="neo-piece-img"
            draggable="false"
          />
        </div>
      </div>

      <!-- МЕНЮ ВИБОРУ ФІГУРИ ПРИ ПЕРЕТВОРЕННІ ПІШАКА -->
      <div v-if="pendingPromotion" class="promotion-backdrop" @pointerdown.stop @click="cancelPromotion">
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
            <img
              :src="getPieceImageUrl(pendingPromotion.color, pType)"
              :alt="pType"
              class="promo-img-icon"
              draggable="false"
            />
          </button>
          <button type="button" class="promo-cancel-btn" @click="cancelPromotion">✕</button>
        </div>
      </div>
    </div>

    <!-- ФІГУРА ПІД КУРСОРОМ ПРИ ПЕРЕТЯГУВАННІ ПО ВСІЙ ДОШЦІ -->
    <div
      v-if="dragging"
      class="drag-ghost-piece"
      :style="{
        left: `${dragging.x - dragging.size / 2}px`,
        top: `${dragging.y - dragging.size / 2}px`,
        width: `${dragging.size}px`,
        height: `${dragging.size}px`
      }"
    >
      <img
        :src="getPieceImageUrl(dragging.piece.color, dragging.piece.type)"
        alt="dragging-piece"
        class="neo-piece-img"
        draggable="false"
      />
    </div>
  </div>
</template>

<style scoped>
.neo-board-shell {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

.neo-board-shell.is-grabbing {
  cursor: grabbing !important;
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

.neo-sq.drag-over {
  box-shadow: inset 0 0 0 4px rgba(255, 255, 255, 0.72);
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
  background: rgba(0, 0, 0, 0.2);
  z-index: 3;
  pointer-events: none;
}

.legal-ring {
  position: absolute;
  inset: 6%;
  border: 5px solid rgba(0, 0, 0, 0.2);
  border-radius: 50%;
  z-index: 3;
  pointer-events: none;
}

.neo-piece {
  width: 94%;
  height: 94%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4;
  pointer-events: none;
  transition: opacity 0.08s ease;
}

.neo-piece.draggable {
  cursor: grab;
}

.neo-piece.origin-faded {
  opacity: 0.25;
}

.neo-piece-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  user-drag: none;
  -webkit-user-drag: none;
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
  padding: 2px;
}

.promo-choice-btn:hover {
  background: #f3f4f6;
}

.promo-img-icon {
  width: 94%;
  height: 94%;
  object-fit: contain;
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
  z-index: 99999;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: scale(1.14);
  filter: drop-shadow(0 10px 16px rgba(0, 0, 0, 0.5));
}
</style>