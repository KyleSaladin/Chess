import { ChessLikeGame } from "./chessLikeGame.js";
import { openCheckersWinOverlay } from "./main.js";
import { Piece } from "./piece.js";

function isJumpMove(piece, fromX, fromY, toX, toY, orthogonalKingJumps) {
    const deltaX = toX - fromX;
    const deltaY = toY - fromY;
    if (Math.abs(deltaX) === 2 && Math.abs(deltaY) === 2) return true;

    return orthogonalKingJumps && piece.isKing &&
        ((Math.abs(deltaX) === 2 && deltaY === 0) ||
         (deltaX === 0 && Math.abs(deltaY) === 2));
}

export class CheckersPiece extends Piece {
    constructor(color, posX, posY, isKing = false) {
        super(isKing ? "King" : "Pawn", color, posX, posY);
        this.isKing = isKing;
        this.image.src = isKing ? "Sprites/CheckersKing.png" : "Sprites/CheckersMan.png";
    }

    getMoves(board) {
        if (board.continuingCapture &&
            (board.continuingCapture[0] !== this.posX ||
             board.continuingCapture[1] !== this.posY)) {
            return [];
        }

        const jumpMoves = this.getJumpMoves(board);
        if (jumpMoves.length > 0) return jumpMoves;

        if (board.continuingCapture) return [];
        if (board.hasJumpForColor(this.color)) return [];

        const moves = [];
        const directions = this.isKing ? [-1, 1] : [this.color === "black" ? -1 : 1];
        for (const yDirection of directions) {
            for (const xDirection of [-1, 1]) {
                const x = this.posX + xDirection;
                const y = this.posY + yDirection;
                if (x >= 0 && x < board.sizeX && y >= 0 && y < board.sizeY &&
                    board.pieces[x][y] === null) {
                    moves.push([x, y]);
                }
            }
        }
        return moves;
    }

    getJumpMoves(board) {
        const moves = [];
        const forward = this.color === "black" ? -1 : 1;
        const directions = this.isKing
            ? [[-1, -1], [1, -1], [-1, 1], [1, 1]]
            : [[-1, forward], [1, forward]];
        if (this.isKing && board.orthogonalKingJumps) {
            directions.push([0, -1], [0, 1], [-1, 0], [1, 0]);
        }

        for (const [deltaX, deltaY] of directions) {
            const middleX = this.posX + deltaX;
            const middleY = this.posY + deltaY;
            const targetX = this.posX + deltaX * 2;
            const targetY = this.posY + deltaY * 2;
            if (targetX < 0 || targetX >= board.sizeX ||
                targetY < 0 || targetY >= board.sizeY) continue;

            const jumped = board.pieces[middleX]?.[middleY];
            if (jumped && jumped.color !== this.color &&
                board.pieces[targetX][targetY] === null) {
                moves.push([targetX, targetY]);
            }
        }
        return moves;
    }

    move(tX, tY, pieces, orthogonalKingJumps = false) {
        const fromX = this.posX;
        const fromY = this.posY;
        if (isJumpMove(this, fromX, fromY, tX, tY, orthogonalKingJumps)) {
            const middleX = fromX + (tX - fromX) / 2;
            const middleY = fromY + (tY - fromY) / 2;
            pieces[middleX][middleY] = null;
        }
        super.move(tX, tY, pieces);

        if (!this.isKing &&
            ((this.color === "white" && tY === pieces[0].length - 1) ||
             (this.color === "black" && tY === 0))) {
            this.isKing = true;
            this.image.src = "Sprites/CheckersKing.png";
        }
    }

    getTypeChar() {
        if (this.isKing) return this.color === "white" ? "W" : "B";
        return this.color === "white" ? "w" : "b";
    }
}

export class Checkers extends ChessLikeGame {
    constructor(posX, posY, tileSize, options = {}) {
        super(posX, posY, 8, 8, tileSize);
        this.variant = options.variant || "checkers";
        this.orthogonalKingJumps = options.orthogonalKingJumps === true;
        this.continuingCapture = null;

        this.layout = options.fullStartingRows
            ? "wwwwwwww".repeat(3) + "--------".repeat(2) + "bbbbbbbb".repeat(3)
            : "-w-w-w-w" +
              "w-w-w-w-" +
              "-w-w-w-w" +
              "--------" +
              "--------" +
              "b-b-b-b-" +
              "-b-b-b-b" +
              "b-b-b-b-";

        this.generatePieces(this.layout);
    }

    generatePieces(layout) {
        for (let x = 0; x < this.sizeX; x++) {
            this.pieces[x] = [];
            for (let y = 0; y < this.sizeY; y++) this.pieces[x][y] = null;
        }

        for (let i = 0; i < layout.length; i++) {
            const x = i % this.sizeX;
            const y = Math.floor(i / this.sizeX);
            const char = layout.charAt(i);
            if (char === "-") continue;

            const piece = new CheckersPiece(
                char === "w" || char === "W" ? "white" : "black",
                x,
                y,
                char === "W" || char === "B"
            );
            this.pieces[x][y] = piece;
        }
        this.continuingCapture = null;
    }

    hasJumpForColor(color) {
        for (let x = 0; x < this.sizeX; x++) {
            for (let y = 0; y < this.sizeY; y++) {
                const piece = this.pieces[x][y];
                if (piece?.color === color && piece.getJumpMoves(this).length > 0) {
                    return true;
                }
            }
        }
        return false;
    }

    getPieceMoves(x, y, desiredColor = this.clientColor) {
        const piece = this.pieces[x]?.[y];
        if (!piece) return [];
        const currentColor = this.turn === 1 ? "white" : "black";
        if (desiredColor !== "both" && desiredColor !== currentColor) return [];
        if (piece.color !== currentColor) return [];
        return piece.getMoves(this);
    }

    validateMoves(potentialMoves) {
        return potentialMoves;
    }

    getAllMoves(currentPlayerColor) {
        const moves = [];
        for (let x = 0; x < this.sizeX; x++) {
            for (let y = 0; y < this.sizeY; y++) {
                const piece = this.pieces[x][y];
                if (!piece || piece.color !== currentPlayerColor) continue;
                for (const move of piece.getMoves(this)) {
                    moves.push([x, y, move[0], move[1], this.previousMove]);
                }
            }
        }
        return moves;
    }

    movePiece(fX, fY, tX, tY, previousMove) {
        const piece = this.pieces[fX]?.[fY];
        if (!piece || !this.containsArray(this.moves, [tX, tY])) return false;

        const beforePieceSet = this._snapshotPieceSet();
        const wasKing = piece.isKing;
        const wasJump = isJumpMove(piece, fX, fY, tX, tY, this.orthogonalKingJumps);
        piece.move(tX, tY, this.pieces, this.orthogonalKingJumps);
        this.previousMove = [fX, fY, tX, tY, piece.type];

        if (wasJump && piece.isKing === wasKing && piece.getJumpMoves(this).length > 0) {
            this.continuingCapture = [tX, tY];
        } else {
            this.continuingCapture = null;
            this.turn *= -1;
        }

        const captured = this._recordCaptures(beforePieceSet);
        const completedMove = this.previousMove;
        Promise.resolve().then(() => {
            this._notifyMove(completedMove, captured);
            this.detectCheckmate(completedMove);
        });
        return true;
    }

    movePieceWithoutValidation(move) {
        if (!move?.[0]) return;
        const [fromX, fromY, toX, toY] = move[0];
        const piece = this.pieces[fromX]?.[fromY];
        if (!piece) return;

        const beforePieceSet = this._snapshotPieceSet();
        const wasKing = piece.isKing;
        const wasJump = isJumpMove(piece, fromX, fromY, toX, toY, this.orthogonalKingJumps);
        piece.move(toX, toY, this.pieces, this.orthogonalKingJumps);
        this.previousMove = [fromX, fromY, toX, toY, piece.type];

        if (wasJump && piece.isKing === wasKing && piece.getJumpMoves(this).length > 0) {
            this.continuingCapture = [toX, toY];
        } else {
            this.continuingCapture = null;
            this.turn *= -1;
        }

        const captured = this._recordCaptures(beforePieceSet);
        const completedMove = this.previousMove;
        Promise.resolve().then(() => {
            this._notifyMove(completedMove, captured);
            this.detectCheckmate(completedMove);
        });
    }

    detectCheckmate() {
        const currentColor = this.turn === 1 ? "white" : "black";
        const hasPieces = this.pieces.some(row => row.some(piece => piece?.color === currentColor));
        if (!hasPieces || this.getAllMoves(currentColor).length === 0) {
            openCheckersWinOverlay(currentColor === "white" ? "black" : "white");
        }
    }
}

export class DoubleCheckers extends Checkers {
    constructor(posX, posY, tileSize) {
        super(posX, posY, tileSize, {
            variant: "doubleCheckers",
            fullStartingRows: true,
            orthogonalKingJumps: true
        });
    }
}
