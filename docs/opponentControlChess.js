import { DefaultChess } from "./defaultChess.js";

export class OpponentControlChess extends DefaultChess {
    constructor(posX, posY, tileSize, mode, moveLimit, variant) {
        super(posX, posY, tileSize);
        this.opponentControlMode = mode;
        this.opponentControlLimit = moveLimit;
        this.opponentControlUses = { white: 0, black: 0 };
        this.dazedSquares = new Map();
        this.variant = variant;
    }

    getPieceMoves(x, y, desiredColor = this.clientColor) {
        if (x < 0 || x >= this.sizeX || y < 0 || y >= this.sizeY) return [];

        const piece = this.pieces[x][y];
        if (!piece) return [];

        const currentPlayerColor = this.turn === 1 ? "white" : "black";
        if (desiredColor !== "both" && desiredColor !== currentPlayerColor) return [];

        if (piece.color === currentPlayerColor) {
            if (this.dazedSquares.get(`${x},${y}`) === currentPlayerColor) return [];
            return super.getPieceMoves(x, y, desiredColor);
        }

        if (piece.type === "King" ||
            this.opponentControlUses[currentPlayerColor] >= this.opponentControlLimit) {
            return [];
        }

        const oldFriendlyCapture = piece.allowFriendlyCapture;
        piece.allowFriendlyCapture = this.opponentControlMode === "cannibal";
        try {
            return piece.getMoves(this, this.previousMove).filter(([toX, toY]) => {
                const targetPiece = this.pieces[toX][toY];
                if (targetPiece && targetPiece.type === "King") return false;
                return this.opponentControlMode !== "nope" ||
                    (targetPiece === null && !this.getCapturedPiece([toX, toY], x, y, this.pieces));
            });
        } finally {
            piece.allowFriendlyCapture = oldFriendlyCapture;
        }
    }

    getAllMoves(currentPlayerColor) {
        const moves = [];
        for (let x = 0; x < this.sizeX; x++) {
            for (let y = 0; y < this.sizeY; y++) {
                if (!this.pieces[x][y]) continue;

                const potentialMoves = this.getPieceMoves(x, y, currentPlayerColor);
                const validMoves = this.validateMoves(potentialMoves, x, y);
                for (const [toX, toY] of validMoves) {
                    moves.push([x, y, toX, toY, this.previousMove]);
                }
            }
        }
        return moves;
    }

    detectCheckmate(previousMove) {
        const currentPlayerColor = this.turn === 1 ? "white" : "black";
        if (this.getAllMoves(currentPlayerColor).length !== 0) return;
        super.detectCheckmate(previousMove);
    }

    movePiece(fX, fY, tX, tY, previousMove) {
        const piece = this.pieces[fX]?.[fY];
        const playerColor = this.turn === 1 ? "white" : "black";
        const moved = super.movePiece(fX, fY, tX, tY, previousMove);
        if (moved && piece) this.recordControlMove(piece, playerColor, tX, tY);
        return moved;
    }

    movePieceWithoutValidation(move) {
        if (!move || !move[0]) return;

        const [fromX, fromY, toX, toY] = move[0];
        const piece = this.pieces[fromX]?.[fromY];
        if (!piece) return;

        const playerColor = this.turn === 1 ? "white" : "black";
        super.movePieceWithoutValidation(move);
        this.recordControlMove(piece, playerColor, toX, toY);
    }

    recordControlMove(piece, playerColor, toX, toY) {
        if (piece.color !== playerColor) {
            this.opponentControlUses[playerColor]++;
            if (this.opponentControlMode === "nope") {
                this.dazedSquares.set(`${toX},${toY}`, piece.color);
            }
        }

        for (const [square, color] of this.dazedSquares) {
            if (color === playerColor) this.dazedSquares.delete(square);
        }
    }
}
