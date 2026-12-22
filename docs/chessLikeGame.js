import { Board } from "./board.js";
import { openCheckmateOverlay } from "./main.js";
import { openStalemateOverlay } from "./main.js";

/**
 * ChessLikeGame class - handles game logic, moves, and turn management
 * Extends the Board class to add chess-specific gameplay
 */
export class ChessLikeGame extends Board {
    constructor(posX, posY, sizeX, sizeY, tileSize) {
        super(posX, posY, sizeX, sizeY, tileSize);

        this.turn = 1; // 1 = white's turn, -1 = black's turn
        this.previousX = -1; // Last selected piece X coordinate
        this.previousY = -1; // Last selected piece Y coordinate
        this.whiteKing = null; // Reference to white king for check detection
        this.blackKing = null; // Reference to black king for check detection
        this.checkHighlightCache = { position: null, previousMove: null, squares: [] };
        this.gameStarted = false // Only allow play when game has started

        // Initialize 2D array for pieces
        this.pieces = [];
        for (let x = 0; x < sizeX; x++) {
            this.pieces[x] = [];
            for (let y = 0; y < sizeY; y++) {
                this.pieces[x][y] = null;
            }
        }

        // Captured piece tracking
        this.capturedPieces = { white: [], black: [] }; // pieces captured, keyed by the CAPTURED piece's own color
        this.onCapture = null; // optional callback: (piece) => void, called whenever a piece is captured
        this.onMove = null; // optional callback: (move, effects) => void, called after completed moves
    }

    draw(ctx, lightColor, darkColor, highlightColor, checkColor, excludedPiece = null){
        const checkedKingSquares = this.getCheckedKingSquares();
        super.draw(ctx, lightColor, darkColor, highlightColor, checkColor, checkedKingSquares)
        this.drawPieces(this.pieces, ctx, lightColor, darkColor, excludedPiece);
    }

    getCheckedKingSquares() {
        if (!this.gameStarted) return [];

        const position = this.getBoardString();
        const cache = this.checkHighlightCache;
        if (cache.position === position && cache.previousMove === this.previousMove) {
            return cache.squares;
        }

        const squares = [];
        for (const king of [this.whiteKing, this.blackKing]) {
            if (king && king.isInCheck(this, this.previousMove)) {
                squares.push([king.posX, king.posY]);
            }
        }

        cache.position = position;
        cache.previousMove = this.previousMove;
        cache.squares = squares;
        return squares;
    }

    /**
     * Assigns king references for check detection
     * Called when kings are placed on the board
     */
    assignKings(piece) {
        if (piece.color === "white") {
            this.whiteKing = piece;
        } else if (piece.color === "black") {
            this.blackKing = piece;
        }
    }

    /**
     * Builds a Set of every piece object currently on the board.
     * Used to diff before/after a move so captures can be detected
     * generically, regardless of variant-specific capture rules
     * (e.g. en passant, or custom PowChess/Shogi capture mechanics).
     */
    _snapshotPieceSet() {
        const set = new Set();
        for (let x = 0; x < this.sizeX; x++) {
            for (let y = 0; y < this.sizeY; y++) {
                if (this.pieces[x][y]) set.add(this.pieces[x][y]);
            }
        }
        return set;
    }

    /**
     * Compares a "before" snapshot of pieces to the current board state.
     * Any piece present before but missing after was captured by this move.
     */
    _recordCaptures(beforePieceSet) {
        const afterPieceSet = this._snapshotPieceSet();
        let captured = false;

        for (const piece of beforePieceSet) {
            if (afterPieceSet.has(piece)) continue;
            captured = true;

            const color = piece.color;
            if (!this.capturedPieces[color]) {
                this.capturedPieces[color] = [];
            }
            this.capturedPieces[color].push(piece);

            console.log("Captured:", color, piece.type);

            if (typeof this.onCapture === "function") {
                this.onCapture(piece);
            }
        }

        return captured;
    }

    _notifyMove(move, captured) {
        if (typeof this.onMove !== "function") return;
        this.onMove(move, {
            captured,
            check: this.getCheckedKingSquares().length > 0
        });
    }

    /**
     * Detects checkmate whenever a move is played
     * Returns true if there is at least one playable move
     */
    detectCheckmate(previousMove) {
        let currentPlayerColor = (this.turn == 1) ? "white" : "black"
        for (let x = 0; x < this.sizeX; x++) {
            for (let y = 0; y < this.sizeY; y++) {
                if (this.pieces[x][y] == null || this.pieces[x][y].color != currentPlayerColor) continue;
                if (this.validateMoves(this.getPieceMoves(x, y, currentPlayerColor), x, y).length != 0) {
                    return
                }
            }
        }

        console.log("Checkmate detected for " + currentPlayerColor);
        const king = currentPlayerColor === "white" ? this.whiteKing : this.blackKing;
        if (king && king.isInCheck(this, previousMove)) {
            console.log("Checkmate");
            openCheckmateOverlay((this.turn == -1) ? "white" : "black");
        }
        else {
            console.log("Stalemate");
            openStalemateOverlay((this.turn == -1) ? "white" : "black");
        }
    }

    getAllMoves(currentPlayerColor){
        let moves = []

        for (let x = 0; x < this.sizeX; x++) {
            for (let y = 0; y < this.sizeY; y++) {
                if (this.pieces[x][y] == null || this.pieces[x][y].color != currentPlayerColor) continue;
                
                let potentialMoves = this.getPieceMoves(x, y, currentPlayerColor)
                
                let thisMoves = this.validateMoves(potentialMoves, x, y);

                for(let move of thisMoves){
                    let thisMove = [x, y, move, this.previousMove]
                    thisMove = [x, y, move[0], move[1], this.previousMove]
                    moves.push(thisMove)
                }
            }
        }

        return moves
    }

    /**
     * Gets valid moves for a piece at given coordinates
     * Checks if it's the correct turn and if the client can move that piece
     */
    getPieceMoves(x, y, desiredColor = this.clientColor) {

        // Check bounds
        if (x < 0 || x >= this.sizeX || y < 0 || y >= this.sizeY) {
            return [];
        }

        const piece = this.pieces[x][y];
        if (!piece) return [];

        const isWhiteTurn = this.turn === 1;
        const isBlackTurn = this.turn === -1;
        const canMoveWhite = desiredColor === "white" || desiredColor === "both";
        const canMoveBlack = desiredColor === "black" || desiredColor === "both";

        if ((isWhiteTurn && piece.color === "white" && canMoveWhite) ||
            (isBlackTurn && piece.color === "black" && canMoveBlack)) {
            return piece.getMoves(this, this.previousMove);
        }

        return [];
    }

    /**
     * Attempts to move a piece from (fX, fY) to (tX, tY)
     * Returns true if the move was successful
     */
    movePiece(fX, fY, tX, tY, previousMove) {
        const piece = this.pieces[fX]?.[fY];
        if (!piece) {
            return false;
        }
        console.log("movePiece called from", fX, fY, "to", tX, tY, "piece:", piece ? piece.type + " " + piece.color : "none");
        console.log("clientColor:", this.clientColor, "turn:", this.turn, "moves:", this.moves);

        if (!this.containsArray(this.moves, [tX, tY])) {
            console.log("Move rejected: target not in moves or color mismatch");
            return false;
        }

        const beforePieceSet = this._snapshotPieceSet();
        const moveCompletion = piece.move(tX, tY, this.pieces, previousMove);
        this.turn *= -1;
        this.previousMove = [fX, fY, tX, tY, piece.type];
        const completedMove = this.previousMove;

        const captured = this._recordCaptures(beforePieceSet);

        console.log("Move applied, new turn:", this.turn, "previousMove:", this.previousMove);

        Promise.resolve(moveCompletion).then(() => {
            this._notifyMove(completedMove, captured);
            this.detectCheckmate(completedMove);
        });

        return true;
    }


    /**
     * Moves a piece without validation (for syncing with server)
     * Used when receiving moves from opponent
     */
    movePieceWithoutValidation(move) {
        if (!move || !move[0]) return;

        const [fromX, fromY, toX, toY] = move[0];
        const piece = this.pieces[fromX][fromY];

        if (!piece) return;

        const beforePieceSet = this._snapshotPieceSet();
        const moveCompletion = piece.move(toX, toY, this.pieces, move[1]);
        this.turn *= -1;
        this.previousMove = [fromX, fromY, toX, toY, piece.type];
        const completedMove = this.previousMove;

        const captured = this._recordCaptures(beforePieceSet);

        Promise.resolve(moveCompletion).then(() => {
            this._notifyMove(completedMove, captured);
            this.detectCheckmate(completedMove);
        });
    }

    /**
     * Handles click events on the board
     * Manages piece selection and movement
     */
    onClick(event) {

        console.log("=== onClick called ===");
        console.log("gameStarted:", this.gameStarted, "clientColor:", this.clientColor, "turn:", this.turn);

        if (!this.gameStarted) {
            console.log("Click ignored: game not started");
            return;
        }

        const rect = event.target.getBoundingClientRect();
        const canvasX = event.clientX - rect.left;
        const canvasY = event.clientY - rect.top;

        let x = Math.floor((canvasX - this.posX) / this.tileSize);
        let y = Math.floor((canvasY - this.posY) / this.tileSize);

        console.log("Raw coords:", x, y);

        if (this.clientColor !== "black") {
            x = this.sizeX - x - 1;
            y = this.sizeY - y - 1;
            console.log("Flipped coords:", x, y);
        }

        if (x < 0 || x >= this.sizeX || y < 0 || y >= this.sizeY) {
            console.log("Click out of bounds");
            return null;
        }

        const piece = this.pieces[x][y];
        console.log("Piece at clicked square:", piece ? piece.type + " " + piece.color : "none");

        let data = null;
        const lastPreviousMove = this.previousMove;

        if (event.button === 0) {
            if (this.moves.length === 0) {
                const potentialMoves = this.getPieceMoves(x, y);
                console.log("Potential moves:", potentialMoves);
                this.moves = this.validateMoves(potentialMoves, x, y);
                console.log("Validated moves:", this.moves);
            } else {
                console.log("Trying to move from", this.previousX, this.previousY, "to", x, y);
                const moved = this.movePiece(this.previousX, this.previousY, x, y, this.previousMove);
                console.log("Move success:", moved);

                if (!moved) {
                    const potentialMoves = this.getPieceMoves(x, y);
                    console.log("New selection potential moves:", potentialMoves);
                    this.moves = this.validateMoves(potentialMoves, x, y);
                    console.log("New selection validated moves:", this.moves);
                } else {
                    this.moves = [];
                    data = [this.previousMove, lastPreviousMove];
                    console.log("Move data to send:", data);
                }
            }

            this.previousX = x;
            this.previousY = y;
            console.log("previousX/previousY set to:", this.previousX, this.previousY);
        }

        return data;
    }


    /**
     * Filters out moves that would put the king in check
     * Returns only legal moves
     */
    validateMoves(potentialMoves, x, y) {
        const validMoves = [];

        for (const move of potentialMoves) {
            if (!this.willBeInCheck(move, x, y)) {
                validMoves.push(move);
            }
        }

        return validMoves;
    }

    /**
     * Checks if a move would result in the king being in check
     * Temporarily makes the move, checks for check, then undoes it
     */
    willBeInCheck(move, x, y) {
        const capturedPiece = this.getCapturedPiece(move, x, y, this.pieces);
        const piece = this.pieces[x][y];
        const targetPiece = this.pieces[move[0]][move[1]];
        const isEnPassantCapture = targetPiece === null && capturedPiece &&
            capturedPiece !== piece && capturedPiece.posX === move[0] &&
            capturedPiece.posY === y;

        if (isEnPassantCapture) {
            this.pieces[capturedPiece.posX][capturedPiece.posY] = null;
        }

        // Temporarily make the move
        this.tempMovePiece(x, y, move[0], move[1]);

        // Check if king is in check after this move
        const inCheck = this.checkForCheck(piece, move);

        // Undo the move
        this.tempMovePiece(move[0], move[1], x, y);
        if (isEnPassantCapture) {
            this.pieces[move[0]][move[1]] = null;
            this.pieces[capturedPiece.posX][capturedPiece.posY] = capturedPiece;
        } else {
            this.pieces[move[0]][move[1]] = capturedPiece;
        }

        return inCheck;
    }

    /**
     * Gets the piece that would be captured by a move
     * Can be overridden by pieces like Pawn for en passant
     */
    getCapturedPiece(move, x, y) {
        return this.pieces[move[0]][move[1]];
    }

    /**
     * Temporarily moves a piece (for check validation)
     * Updates the piece's position so check detection works correctly
     */
    tempMovePiece(fX, fY, tX, tY) {
        const piece = this.pieces[fX][fY];
        this.pieces[tX][tY] = piece;
        this.pieces[fX][fY] = null;

        // Update piece position for accurate check detection
        if (piece) {
            piece.posX = tX;
            piece.posY = tY;
        }
    }

    /**
     * Checks if the current player's king is in check
     */
    checkForCheck(piece, move) {
        if (this.turn === 1) {
            // White's turn - check if white king is in check
            if (piece.type === "King") {
                // King is moving - check new position
                return this.whiteKing.isInCheck(this, this.previousMove, move[0], move[1]);
            }
            // Other piece moving - check king's current position
            return this.whiteKing.isInCheck(this, this.previousMove);
        } else {
            // Black's turn - check if black king is in check
            if (piece.type === "King") {
                return this.blackKing.isInCheck(this, this.previousMove, move[0], move[1]);
            }
            return this.blackKing.isInCheck(this, this.previousMove);
        }
    }

    /**
     * Converts the board to a string representation for syncing with server
     * Format: each piece represented by its type character, '-' for empty
     */
    getBoardString() {
        let boardString = "";

        for (let y = 0; y < this.sizeY; y++) {
            for (let x = 0; x < this.sizeX; x++) {
                const piece = this.pieces[x][y];
                boardString += piece ? piece.getTypeChar() : "-";
            }
        }

        return boardString;
    }

    /**
     * Utility function to check if array contains a specific coordinate pair
     */
    containsArray(array, pair) {
        if (array.length === 0) return false;

        return array.some(sub =>
            sub.length === pair.length &&
            sub.every((val, i) => val === pair[i])
        );
    }
}
