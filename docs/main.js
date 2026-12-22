import { DefaultChess } from './defaultChess.js';
import { PowChess } from './powChess.js';
import { ShogiGame } from './shogi.js';
import { OpponentControlChess } from './opponentControlChess.js';
import { Checkers, DoubleCheckers } from './checkers.js';
import { RandomAI } from './RandomAI.js';
import { playMoveSound, setSoundEnabled, unlockSound } from './soundEffects.js';
import { io } from "https://cdn.socket.io/4.5.4/socket.io.esm.min.js";

// Initialize socket connection
const socket = io("https://chess-4bq0.onrender.com");

// Get DOM elements
const canvas = document.getElementById("MainCanvas");
const ctx = canvas.getContext("2d");
const turnIndicator = document.getElementById("TurnIndicator");
const colorPickerDark = document.getElementById("ColorPickerDark");
const colorPickerLight = document.getElementById("ColorPickerLight");
const colorPickerHighlight = document.getElementById("ColorPickerHighlight");
const colorPickerCheck = document.getElementById("ColorPickerCheck");
const soundEffectsToggle = document.getElementById("SoundEffectsToggle");
const gameEndOverlay = document.getElementById("endGameOverlay");
let gameEndText = document.getElementById("EndGameText");

gameEndOverlay.style.display = "none";
soundEffectsToggle.addEventListener("change", () => {
    setSoundEnabled(soundEffectsToggle.checked);
});
document.addEventListener("pointerdown", unlockSound);

const selectedVariant = document.getElementById("SelectedVariant");
const variantList = document.getElementById("VariantList");
const variantArrow = document.getElementById("VariantArrow"); 
const findMatchButton = document.getElementById("FindMatchButton");
const cancelMatchmakingButton = document.getElementById("CancelMatchmakingButton");
const matchmakingStatus = document.getElementById("MatchmakingStatus");

//Select default variant on load
document.querySelector(".variant-text").dataset.variant = "Chess";

selectedVariant.addEventListener("click", () => {
    const isOpen = variantList.classList.contains("open");
    variantList.classList.toggle("open", !isOpen);
    variantArrow.classList.toggle("open", !isOpen);
    selectedVariant.setAttribute("aria-expanded", String(!isOpen));
});

const colorPanelWrapper = document.getElementById("ColorPanelWrapper");
const colorToggle = document.getElementById("ColorToggle");

colorToggle.addEventListener("click", () => {
    const isCollapsed = colorPanelWrapper.classList.toggle("collapsed");
    colorToggle.setAttribute("aria-expanded", String(!isCollapsed));
});

variantList.querySelectorAll("li").forEach(item => {
  item.addEventListener("click", () => {
    const variantTextEl = document.querySelector(".variant-text");
    variantTextEl.textContent = item.textContent;
    variantTextEl.dataset.variant = item.dataset.variant;
    variantList.querySelectorAll("li").forEach(option => {
        option.setAttribute("aria-selected", String(option === item));
    });
    variantList.classList.remove("open");
    variantArrow.classList.remove("open");
    selectedVariant.setAttribute("aria-expanded", "false");
  });
});

document.getElementById("PlayButton").addEventListener("click", () => setChessVariant());

// Add event listeners for return button
document.getElementById("ReturnButton").addEventListener("click", leaveMatch);

// Add event listeners for room controls
document.getElementById("JoinRoomButton").addEventListener("click", joinRoom);
findMatchButton.addEventListener("click", findMatch);
cancelMatchmakingButton.addEventListener("click", cancelMatchmaking);
document.getElementById("SinglePlayerButton").addEventListener("click", joinSinglePlayer);
document.getElementById("AIButton").addEventListener("click", joinAgainstAI)

// Setup canvas with proper DPI scaling
const DPR = window.devicePixelRatio || 1;
const displayWidth = Math.min(window.innerWidth, window.innerHeight) - 25;
const displayHeight = Math.min(window.innerWidth, window.innerHeight) - 25;

canvas.width = displayWidth * DPR;
canvas.height = displayHeight * DPR;
canvas.style.width = `${displayWidth}px`;
canvas.style.height = `${displayHeight}px`;

// Scale context to match DPR and disable smoothing for crisp pixels
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
ctx.imageSmoothingEnabled = false;

// Initialize colors from color pickers
let darkColor = hexToRgba(colorPickerDark.value, 1);
let lightColor = hexToRgba(colorPickerLight.value, 1);
let highlightColor = hexToRgba(colorPickerHighlight.value, 0.5);
let checkColor = hexToRgba(colorPickerCheck.value, 0.58);

// Update colors when color pickers change
colorPickerDark.addEventListener("input", () => {
    darkColor = hexToRgba(colorPickerDark.value, 1);
    renderCapturedPieces();
    updateTurnIndicator();
});

colorPickerLight.addEventListener("input", () => {
    lightColor = hexToRgba(colorPickerLight.value, 1);
    renderCapturedPieces();
    updateTurnIndicator();
});

colorPickerHighlight.addEventListener("input", () => {
    highlightColor = hexToRgba(colorPickerHighlight.value, 0.5);
});

colorPickerCheck.addEventListener("input", () => {
    checkColor = hexToRgba(colorPickerCheck.value, 0.58);
});

// ---------------------------------------------------------------------------
// Captured pieces panels
// ---------------------------------------------------------------------------

const capturedByWhitePanel = document.getElementById("CapturedByWhitePanel");
const capturedByBlackPanel = document.getElementById("CapturedByBlackPanel");
const capturedByWhiteIcons = document.getElementById("CapturedByWhiteIcons");
const capturedByBlackIcons = document.getElementById("CapturedByBlackIcons");
const capturedPieceIcons = new Map();

// Below this viewport width (or if there isn't enough room beside the board)
// the panels stack above/below the board instead of sitting at its sides.
const NARROW_LAYOUT_BREAKPOINT = 700;

/**
 * Adds an icon for a captured piece to the correct panel.
 * A captured WHITE piece is credited to black's panel, and vice versa.
 */
function addCapturedPieceIcon(piece) {
    const icon = document.createElement("canvas");
    const label = `Captured ${piece.color} ${piece.type}`;
    icon.width = Math.round(64 * DPR);
    icon.height = Math.round(64 * DPR);
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", `${label}; click or drag to place`);
    icon.className = "captured-piece-icon";
    icon.title = "Click or drag to place this captured piece";
    icon.draggable = myBoard.variant === "shogi";
    icon.addEventListener("click", () => {
        if (myBoard.variant !== "shogi") return;
        selectCapturedIcon(piece, icon);
    });
    icon.addEventListener("dragstart", (event) => {
        if (myBoard.variant !== "shogi" || !selectCapturedIcon(piece, icon)) {
            event.preventDefault();
            return;
        }
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", "shogi-piece");
        canvas.classList.add("drop-target");
    });
    icon.addEventListener("dragend", () => {
        canvas.classList.remove("drop-target");
    });
    capturedPieceIcons.set(piece, icon);

    if (piece.color === "white") {
        capturedByBlackIcons.appendChild(icon);
    } else {
        capturedByWhiteIcons.appendChild(icon);
    }

    renderCapturedPiece(piece, icon);
    layoutCapturedPanels();
}

function selectCapturedIcon(piece, icon) {
    if (!myBoard.selectCapturedPiece(piece)) return false;

    document.querySelectorAll(".captured-piece-icon").forEach(pieceIcon => {
        pieceIcon.classList.remove("selected");
    });
    icon.classList.add("selected");
    return true;
}

function renderCapturedPieces() {
    capturedPieceIcons.forEach((icon, piece) => renderCapturedPiece(piece, icon));
}

function renderCapturedPiece(piece, icon) {
    const image = piece.image;
    if (!image.complete || image.naturalWidth === 0) {
        image.addEventListener("load", () => renderCapturedPiece(piece, icon), { once: true });
        return;
    }

    const iconContext = icon.getContext("2d");
    iconContext.setTransform(DPR, 0, 0, DPR, 0, 0);
    iconContext.clearRect(0, 0, 64, 64);
    iconContext.imageSmoothingEnabled = false;
    iconContext.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, 0, 0, 64, 64);
    iconContext.fillStyle = piece.setAlpha(piece.color === "white" ? lightColor : darkColor, 1);
    iconContext.globalCompositeOperation = "multiply";
    iconContext.fillRect(0, 0, 64, 64);
    iconContext.globalCompositeOperation = "destination-in";
    iconContext.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight, 0, 0, 64, 64);
    iconContext.globalCompositeOperation = "source-over";
}

/** Clears both captured-piece panels (called whenever a new game starts). */
function resetCapturedPanels() {
    capturedByWhiteIcons.innerHTML = "";
    capturedByBlackIcons.innerHTML = "";
    capturedPieceIcons.clear();
}

/**
 * Positions the captured-piece panels relative to the board's actual
 * on-screen bounding box, switching between side panels and stacked
 * top/bottom panels depending on available width.
 */
function layoutCapturedPanels() {
    const rect = canvas.getBoundingClientRect();
    const roomOnSides = window.innerWidth - rect.width > 260;
    const useSideLayout = roomOnSides && window.innerWidth >= NARROW_LAYOUT_BREAKPOINT;

    [capturedByWhitePanel, capturedByBlackPanel].forEach(panel => {
        panel.style.top = "";
        panel.style.bottom = "";
        panel.style.left = "";
        panel.style.right = "";
        panel.style.transform = "";
    });

    if (useSideLayout) {
        capturedByBlackPanel.classList.remove("horizontal");
        capturedByBlackPanel.classList.add("vertical");
        capturedByWhitePanel.classList.remove("horizontal");
        capturedByWhitePanel.classList.add("vertical");

        // Black's captures (of white pieces) sit to the left of the board,
        // white's captures (of black pieces) sit to the right.
        capturedByBlackPanel.style.top = `${rect.top}px`;
        capturedByBlackPanel.style.left = `${Math.max(rect.left - 110, 10)}px`;

        capturedByWhitePanel.style.top = `${rect.top}px`;
        capturedByWhitePanel.style.left = `${rect.right + 20}px`;
    } else {
        capturedByBlackPanel.classList.remove("vertical");
        capturedByBlackPanel.classList.add("horizontal");
        capturedByWhitePanel.classList.remove("vertical");
        capturedByWhitePanel.classList.add("horizontal");

        // Stack above/below the board on narrow screens. Measure each
        // panel's actual rendered height (it changes as pieces are
        // captured) so the top panel's bottom edge never overlaps the
        // board instead of guessing a fixed offset.
        const gap = 10;
        const blackPanelHeight = capturedByBlackPanel.offsetHeight;

        capturedByBlackPanel.style.left = "50%";
        capturedByBlackPanel.style.transform = "translateX(-50%)";
        capturedByBlackPanel.style.top = `${Math.max(rect.top - blackPanelHeight - gap, 5)}px`;

        capturedByWhitePanel.style.left = "50%";
        capturedByWhitePanel.style.transform = "translateX(-50%)";
        capturedByWhitePanel.style.top = `${rect.bottom + gap}px`;
    }
}

window.addEventListener("resize", layoutCapturedPanels);
window.addEventListener("load", layoutCapturedPanels);
layoutCapturedPanels();

// ---------------------------------------------------------------------------

// Socket event handlers
socket.on("assignColor", (color) => {
    console.log("Assigned color:", color);
    myBoard.clientColor = color;
});

socket.on("updateBoard", (data) => {
    // Update board with move from opponent
    if (data && data[0] && data[0].length > 0) {
        myBoard.movePieceWithoutValidation(data);
    }
});

socket.on("requestBoardPosition", () => {
    // Only white player sends board position (host)
    if (myBoard.clientColor === "white") {
        const boardString = myBoard.getBoardString();
        console.log("Sending board position:", boardString);
        socket.emit("returnBoardPosition", boardString);
    }
});

socket.on("retrieveBoardPosition", (data) => {
    // Only black player receives board position (guest)
    if (myBoard.clientColor === "black") {
        console.log("Received board position:", data);
        myBoard.generatePieces(data);
    }
});

//Only start game when both players are connected
socket.on("startGame", () => {
    console.log("Starting game, clientColor =", myBoard.clientColor);
    myBoard.gameStarted = true;
    console.log("gameStarted =", myBoard.gameStarted);
});

socket.on("matchmakingWaiting", ({ variant }) => {
    const variantName = document.getElementById("VariantLabel").textContent || variant;
    setMatchmakingState(true, `Waiting for another ${variantName} player...`);
});

socket.on("matchFound", ({ variant }) => {
    const variantName = document.getElementById("VariantLabel").textContent || variant;
    setMatchmakingState(false, `Opponent found for ${variantName}.`);
    connected = true;
    closeRoomOverlay();
});

socket.on("matchmakingError", (message) => {
    setMatchmakingState(false, message || "Could not start matchmaking.");
});

socket.on("matchmakingCancelled", () => {
    setMatchmakingState(false, "Search cancelled.");
});

socket.on("disconnect", () => {
    if (matchmakingActive) {
        setMatchmakingState(false, "Connection lost. Start a new search when reconnected.");
    }
});

socket.on("roomClosed", () => {
    leaveMatch()
});


function leaveMatch() {
    setMatchmakingState(false, "");
    leaveRoom();
    document.getElementById("variantOverlay").style.display = "flex";
    document.getElementById("roomOverlay").style.display = "flex";
    resetCapturedPanels();
    myAI = null;
    singlePlayer = false;
}

function setChessVariant() {
    const variant = document.querySelector(".variant-text").dataset.variant;
    document.getElementById("VariantLabel").textContent = "";
    if (variant === "PowChess") {

        // Calculate tile size and center the board
        const tileSize = Math.min(displayWidth, displayHeight) / 11; // Divide by max board dimension
        const boardWidth = tileSize * 11; // PowChess is 11x10
        const boardHeight = tileSize * 10;
        const offsetX = (displayWidth - boardWidth) / 2;
        const offsetY = (displayHeight - boardHeight) / 2;

        // Initialize the chess board
        myBoard = new PowChess(offsetX, offsetY, tileSize);

        document.getElementById("VariantLabel").textContent += "Pow Chess";

    } else if (variant === "Chess") {

        // Calculate tile size and center the board
        const tileSize = Math.min(displayWidth, displayHeight) / 8; // Divide by max board dimension
        const boardWidth = tileSize * 8; // PowChess is 11x10
        const boardHeight = tileSize * 8;
        const offsetX = (displayWidth - boardWidth) / 2;
        const offsetY = (displayHeight - boardHeight) / 2;

        // Initialize the chess board
        myBoard = new DefaultChess(offsetX, offsetY, tileSize);

        document.getElementById("VariantLabel").textContent += "Chess";
    } else if (variant === "Shogi") {
        // Calculate tile size and center the board
        const tileSize = Math.min(displayWidth, displayHeight) / 9; // Divide by max board dimension
        const boardWidth = tileSize * 9; // Shogi is 9x9
        const boardHeight = tileSize * 9;
        const offsetX = (displayWidth - boardWidth) / 2;
        const offsetY = (displayHeight - boardHeight) / 2;
        // Initialize the chess board
        myBoard = new ShogiGame(offsetX, offsetY, tileSize);
        document.getElementById("VariantLabel").textContent += "Shogi";
    } else if (variant === "Checkers") {
        const tileSize = Math.min(displayWidth, displayHeight) / 8;
        const boardWidth = tileSize * 8;
        const boardHeight = tileSize * 8;
        const offsetX = (displayWidth - boardWidth) / 2;
        const offsetY = (displayHeight - boardHeight) / 2;
        myBoard = new Checkers(offsetX, offsetY, tileSize);
        document.getElementById("VariantLabel").textContent += "Checkers";
    } else if (variant === "DoubleCheckers") {
        const tileSize = Math.min(displayWidth, displayHeight) / 8;
        const boardWidth = tileSize * 8;
        const boardHeight = tileSize * 8;
        const offsetX = (displayWidth - boardWidth) / 2;
        const offsetY = (displayHeight - boardHeight) / 2;
        myBoard = new DoubleCheckers(offsetX, offsetY, tileSize);
        document.getElementById("VariantLabel").textContent += "Double Checkers";
    } else if (variant.startsWith("CannibalChess") || variant.startsWith("NopeChess")) {
        const tileSize = Math.min(displayWidth, displayHeight) / 8;
        const boardWidth = tileSize * 8;
        const boardHeight = tileSize * 8;
        const offsetX = (displayWidth - boardWidth) / 2;
        const offsetY = (displayHeight - boardHeight) / 2;
        const mode = variant.startsWith("CannibalChess") ? "cannibal" : "nope";
        const moveLimit = variant.endsWith("3") ? 3 : 1;
        const label = `${mode === "cannibal" ? "Cannibal" : "Nope"} Chess +${moveLimit}`;
        myBoard = new OpponentControlChess(offsetX, offsetY, tileSize, mode, moveLimit, variant);
        document.getElementById("VariantLabel").textContent += label;
    } else {
        const variantTextEl = document.querySelector(".variant-text");
        variantTextEl.textContent = "Variant Unavailable";
        return; // Invalid variant
    }

    // Reset and hook up the captured-pieces panels for the new game
    resetCapturedPanels();
    myBoard.onCapture = addCapturedPieceIcon;
    myBoard.onMove = (move, effects) => playMoveSound(effects);
    myBoard.onDrop = (piece) => {
        const icon = capturedPieceIcons.get(piece);
        if (icon) icon.remove();
        capturedPieceIcons.delete(piece);
        layoutCapturedPanels();
    };
    layoutCapturedPanels();

    document.getElementById("variantOverlay").style.display = "none";
}


// Room management functions

function closeRoomOverlay() {
    document.getElementById("roomOverlay").style.display = "none";
}

/**
 * Shows promotion popup and returns a promise that resolves with the selected piece class
 */
export function showPromotionPopup(color, promotionPieces) {
    return new Promise((resolve) => {
        const overlay = document.getElementById('promotionOverlay');
        const piecesContainer = document.getElementById('promotionPieces');

        // Clear existing pieces
        piecesContainer.innerHTML = '';

        // Display each piece type from the promotionPieces array
        promotionPieces.forEach(PieceClass => {
            const pieceDiv = document.createElement('div');
            pieceDiv.className = 'promotion-piece';

            // Create a temporary instance to get the image path
            const tempPiece = new PieceClass(color, 0, 0);

            // Create image element
            const img = document.createElement('img');
            img.src = tempPiece.image.src;
            img.alt = 'promotion option';

            pieceDiv.appendChild(img);

            // Handle selection
            pieceDiv.addEventListener('click', () => {
                overlay.classList.remove('active');
                resolve(PieceClass);
            });

            piecesContainer.appendChild(pieceDiv);
        });

        overlay.classList.add('active');
    });
}

function joinRoom() {
    if (matchmakingActive) return;

    const roomId = document.getElementById("JoinRoomInput").value.trim();
    if (roomId) {
        socket.emit("joinRoom", roomId + myBoard.variant);
        closeRoomOverlay();
        connected = true;
    }
}

function findMatch() {
    if (matchmakingActive) return;
    if (!socket.connected) {
        setMatchmakingState(false, "The game server is unavailable. Try again shortly.");
        return;
    }

    const variant = document.querySelector(".variant-text").dataset.variant;
    setMatchmakingState(true, "Searching for another player...");
    socket.emit("findMatch", variant);
}

function cancelMatchmaking() {
    if (!matchmakingActive) return;
    socket.emit("cancelMatchmaking");
    setMatchmakingState(false, "Search cancelled.");
}

function setMatchmakingState(searching, message) {
    matchmakingActive = searching;
    findMatchButton.hidden = searching;
    cancelMatchmakingButton.hidden = !searching;
    matchmakingStatus.textContent = message;
    matchmakingStatus.hidden = !message;

    document.getElementById("SinglePlayerButton").disabled = searching;
    document.getElementById("AIButton").disabled = searching;
    document.getElementById("JoinRoomInput").disabled = searching;
    document.getElementById("JoinRoomButton").disabled = searching;
}

function leaveRoom() {
    gameEndOverlay.style.display = "none";
    socket.emit("disconnectUser");
    connected = false;
}

export function openCheckmateOverlay(winner) {
    gameEndText.textContent = winner === "white" ? "White Wins by Checkmate!" : "Black Wins by Checkmate!";
    document.getElementById("endGameOverlay").style.display = "flex";
}

export function openCheckersWinOverlay(winner) {
    gameEndText.textContent = winner === "white" ? "White Wins!" : "Black Wins!";
    document.getElementById("endGameOverlay").style.display = "flex";
}

export function openStalemateOverlay() {
    gameEndText.textContent = "Game Drawn by Stalemate!";
    document.getElementById("endGameOverlay").style.display = "flex";
}

function joinSinglePlayer() {
    singlePlayer = true;
    closeRoomOverlay();
    connected = true;
    myBoard.gameStarted = true;
    // In single player, allow both colors to be controlled
    myBoard.clientColor = "both";
}

function joinAgainstAI() {
    singlePlayer = true;
    closeRoomOverlay();
    connected = true;
    myBoard.gameStarted = true;
    // Against AI, choose random color to play as
    let playerColor = 0 //Math.round(Math.random())
    myBoard.clientColor = (playerColor == 0) ? "white" : "black";
    let aiColor = (playerColor == 1) ? "white" : "black";
    myAI = new RandomAI(myBoard, aiColor)
}

function processPlayerMove(move) {
    if (move != null && !singlePlayer) {
        console.log("Sending move to server:", move);
        socket.emit("move", move);
    }

    if (move != null && myAI != null) {
        myAI.move();
    }
}

let activeBoardPointer = null;
let hoveredBoardPiece = null;
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function shakeBoardPiece(piece) {
    if (!reducedMotionQuery.matches) {
        piece.shakeStartedAt = performance.now();
    }
}

function getPieceAtPointer(event) {
    const rect = canvas.getBoundingClientRect();
    let x = Math.floor((event.clientX - rect.left - myBoard.posX) / myBoard.tileSize);
    let y = Math.floor((event.clientY - rect.top - myBoard.posY) / myBoard.tileSize);

    if (myBoard.clientColor !== "black") {
        x = myBoard.sizeX - x - 1;
        y = myBoard.sizeY - y - 1;
    }

    return myBoard.pieces[x]?.[y] || null;
}

canvas.addEventListener("pointerdown", (event) => {
    if (!connected || event.button !== 0) return;

    const hadSelectedHandPiece = Boolean(myBoard.selectedHandPiece);
    processPlayerMove(myBoard.onClick(event));

    if (hadSelectedHandPiece || myBoard.moves.length === 0) return;

    const piece = myBoard.pieces[myBoard.previousX]?.[myBoard.previousY];
    if (!piece) return;
    shakeBoardPiece(piece);

    const rect = canvas.getBoundingClientRect();
    const screenX = myBoard.clientColor === "black"
        ? piece.posX
        : myBoard.sizeX - 1 - piece.posX;
    const screenY = myBoard.clientColor === "black"
        ? piece.posY
        : myBoard.sizeY - 1 - piece.posY;
    const pieceLeft = myBoard.posX + screenX * myBoard.tileSize;
    const pieceTop = myBoard.posY + screenY * myBoard.tileSize;

    activeBoardPointer = {
        pointerId: event.pointerId,
        piece,
        startX: event.clientX,
        startY: event.clientY,
        clientX: event.clientX,
        clientY: event.clientY,
        grabOffsetX: event.clientX - rect.left - pieceLeft,
        grabOffsetY: event.clientY - rect.top - pieceTop,
        dragging: false
    };
    canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
    if (!activeBoardPointer) {
        const piece = connected ? getPieceAtPointer(event) : null;
        if (piece !== hoveredBoardPiece) {
            hoveredBoardPiece = piece;
            if (piece) shakeBoardPiece(piece);
        }
    }

    const drag = activeBoardPointer;
    if (!drag || drag.pointerId !== event.pointerId) return;

    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    if (!drag.dragging &&
        Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 6) {
        drag.dragging = true;
        canvas.classList.add("board-dragging");
    }
});

canvas.addEventListener("pointerleave", () => {
    hoveredBoardPiece = null;
});

canvas.addEventListener("pointerup", (event) => {
    const drag = activeBoardPointer;
    if (!drag || drag.pointerId !== event.pointerId) return;

    activeBoardPointer = null;
    canvas.classList.remove("board-dragging");
    if (drag.dragging) {
        processPlayerMove(myBoard.onClick(event));
    }
});

canvas.addEventListener("pointercancel", () => {
    activeBoardPointer = null;
    canvas.classList.remove("board-dragging");
});

canvas.addEventListener("dragover", (event) => {
    if (myBoard.variant === "shogi" && myBoard.selectedHandPiece) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
    }
});

canvas.addEventListener("drop", (event) => {
    if (myBoard.variant !== "shogi" || !myBoard.selectedHandPiece) return;

    event.preventDefault();
    const piece = myBoard.selectedHandPiece;
    const move = myBoard.onClick({
        target: canvas,
        clientX: event.clientX,
        clientY: event.clientY,
        button: 0
    });
    canvas.classList.remove("drop-target");

    if (move == null) {
        const icon = capturedPieceIcons.get(piece);
        if (icon) {
            icon.classList.remove("invalid-drop");
            void icon.offsetWidth;
            icon.classList.add("invalid-drop");
            window.setTimeout(() => icon.classList.remove("invalid-drop"), 300);
        }
        return;
    }

    processPlayerMove(move);
});

// Game state variables
let singlePlayer = false;
let connected = false;
let matchmakingActive = false;

let myBoard = new DefaultChess(0, 0, 60); // Temporary initialization
let myAI = null
let displayedTurn = null;
let displayedTurnColor = null;

// Start animation loop
animate();

function animate() {
    updateTurnIndicator();

    // Clear canvas
    ctx.clearRect(0, 0, displayWidth, displayHeight);

    const drag = activeBoardPointer;
    if (drag && drag.dragging) {
        const piece = drag.piece;
        const sourceX = piece.posX;
        const sourceY = piece.posY;
        myBoard.draw(ctx, lightColor, darkColor, highlightColor, checkColor, piece);

        const rect = canvas.getBoundingClientRect();
        const screenX = (drag.clientX - rect.left - drag.grabOffsetX - myBoard.posX) / myBoard.tileSize;
        const screenY = (drag.clientY - rect.top - drag.grabOffsetY - myBoard.posY) / myBoard.tileSize;
        const pieceX = myBoard.clientColor === "black" ? screenX : myBoard.sizeX - 1 - screenX;
        const pieceY = myBoard.clientColor === "black" ? screenY : myBoard.sizeY - 1 - screenY;

        ctx.save();
        ctx.globalAlpha = 0.9;
        piece.posX = pieceX;
        piece.posY = pieceY;
        try {
            piece.draw(
                ctx,
                myBoard.tileSize,
                lightColor,
                darkColor,
                myBoard.clientColor,
                myBoard.sizeX,
                myBoard.sizeY,
                myBoard.posX,
                myBoard.posY,
                myBoard.tileSize
            );
        } finally {
            piece.posX = sourceX;
            piece.posY = sourceY;
            ctx.restore();
        }
    } else {
        myBoard.draw(ctx, lightColor, darkColor, highlightColor, checkColor);
    }

    requestAnimationFrame(animate);
}

function updateTurnIndicator() {
    if (!connected || !myBoard.gameStarted) {
        turnIndicator.hidden = true;
        canvas.classList.remove("turn-white", "turn-black");
        displayedTurn = null;
        displayedTurnColor = null;
        return;
    }

    const turn = myBoard.turn === 1 ? "white" : "black";
    const color = turn === "white" ? colorPickerLight.value : colorPickerDark.value;
    if (turn === displayedTurn && color === displayedTurnColor) return;

    displayedTurn = turn;
    displayedTurnColor = color;
    turnIndicator.textContent = `${turn.toUpperCase()} TO MOVE`;
    turnIndicator.style.setProperty("--turn-color", color);
    turnIndicator.style.setProperty("--turn-glow", hexToRgba(color, 0.5));
    turnIndicator.hidden = false;

    canvas.classList.remove("turn-white", "turn-black");
    canvas.classList.add(`turn-${turn}`);
    canvas.style.setProperty("--turn-color", color);
    canvas.style.setProperty("--turn-glow", hexToRgba(color, 0.62));
}

/**
 * Converts hex color to RGBA format
 * @param {string} hex - Hex color code (e.g., "#FBF3D7")
 * @param {number} alpha - Alpha value (0-1)
 * @returns {string} RGBA color string
 */
function hexToRgba(hex, alpha) {
    hex = hex.replace(/^#/, '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}