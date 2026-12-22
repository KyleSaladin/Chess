
// ==================== SHOGI GAME BOARD ====================
import { ChessLikeGame } from './chessLikeGame.js';
import {
    DragonHorse,
    DragonKing,
    PromotedSilverGeneral,
    PromotedKnight,
    PromotedLance,
    ShogiKing,
    Tokin
} from './shogiPieces.js';
import { GoldGeneral } from './shogiPieces.js';
import { SilverGeneral } from './shogiPieces.js';
import { ShogiBishop } from './shogiPieces.js';
import { ShogiRook } from './shogiPieces.js';
import { ShogiKnight } from './shogiPieces.js';
import { ShogiPawn } from './shogiPieces.js';
import { Lance } from './shogiPieces.js';


/**
 * Standard 9x9 Shogi game
 */
export class ShogiGame extends ChessLikeGame {
    constructor(posX, posY, tileSize) {
        super(posX, posY, 9, 9, tileSize);

        // Shogi starting position (9x9 board)
        // Layout from white's perspective (bottom to top):
        // l = lance, n = knight, s = silver, g = gold, k = king, b = bishop, r = rook, p = pawn
        // Uppercase for black pieces
        this.layout =
            "lnsgkgsnl" +
            "-r-----b-" +
            "ppppppppp" +
            "---------" +
            "---------" +
            "---------" +
            "PPPPPPPPP" +
            "-B-----R-" +
            "LNSGKGSNL"

        this.pieceTypes = {
            // White pieces (lowercase)
            l: (x, y) => new Lance("white", x, y),
            n: (x, y) => new ShogiKnight("white", x, y),
            s: (x, y) => new SilverGeneral("white", x, y),
            g: (x, y) => new GoldGeneral("white", x, y),
            k: (x, y) => new ShogiKing("white", x, y),
            b: (x, y) => new ShogiBishop("white", x, y),
            r: (x, y) => new ShogiRook("white", x, y),
            p: (x, y) => new ShogiPawn("white", x, y),
            h: (x, y) => new DragonHorse("white", x, y), // Promoted Bishop
            d: (x, y) => new DragonKing("white", x, y), // Promoted Rook
            z: (x, y) => new PromotedSilverGeneral("white", x, y), // Promoted Silver
            m: (x, y) => new PromotedKnight("white", x, y), // Promoted Knight
            v: (x, y) => new PromotedLance("white", x, y), // Promoted Lance
            t: (x, y) => new Tokin("white", x, y), // Promoted Pawn

            // Black pieces (uppercase)
            L: (x, y) => new Lance("black", x, y),
            N: (x, y) => new ShogiKnight("black", x, y),
            S: (x, y) => new SilverGeneral("black", x, y),
            G: (x, y) => new GoldGeneral("black", x, y),
            K: (x, y) => new ShogiKing("black", x, y),
            B: (x, y) => new ShogiBishop("black", x, y),
            R: (x, y) => new ShogiRook("black", x, y),
            P: (x, y) => new ShogiPawn("black", x, y),
            H: (x, y) => new DragonHorse("black", x, y), // Promoted Bishop
            D: (x, y) => new DragonKing("black", x, y), // Promoted Rook
            Z: (x, y) => new PromotedSilverGeneral("black", x, y), // Promoted Silver
            M: (x, y) => new PromotedKnight("black", x, y), // Promoted Knight
            V: (x, y) => new PromotedLance("black", x, y), // Promoted Lance
            T: (x, y) => new Tokin("black", x, y) // Promoted Pawn
        };

        this.variant = "shogi";

        this.generatePieces(this.layout);
    }

    generatePieces(layout) {
        for (let x = 0; x < this.sizeX; x++) {
            this.pieces[x] = [];
            for (let y = 0; y < this.sizeY; y++) {
                this.pieces[x][y] = null;
            }
        }
        this.whiteKing = null;
        this.blackKing = null;

        // Place pieces from layout string
        for (let i = 0; i < layout.length; i++) {
            const x = i % this.sizeX;
            const y = Math.floor(i / this.sizeX);
            const char = layout.charAt(i);

            if (char !== '-') {
                const piece = this.pieceTypes[char]?.(x, y);
                this.pieces[x][y] = piece;

                if (piece && (piece.type === "ShogiKing")) {
                    console.log("Assigning king:", piece);
                    this.assignKings(piece);
                }
            }
        }
}
    getCapturedOwner(capturedPiece) {
        return capturedPiece.color === "white" ? "black" : "white";
    }

    selectCapturedPiece(capturedPiece) {
        if (!capturedPiece) return false;

        const owner = this.getCapturedOwner(capturedPiece);
        if ((this.turn === 1 && owner !== "white") ||
            (this.turn === -1 && owner !== "black")) {
            return false;
        }

        this.selectedHandPiece = capturedPiece;
        this.moves = [];
        return true;
    }

    demoteCapturedPiece(capturedPiece, owner) {
        const typeToClass = {
            DragonHorse: ShogiBishop,
            DragonKing: ShogiRook,
            PromotedSilverGeneral: SilverGeneral,
            PromotedKnight: ShogiKnight,
            PromotedLance: Lance,
            Tokin: ShogiPawn
        };
        const PieceClass = typeToClass[capturedPiece.type] || this._capturedPieceClass(capturedPiece.type);
        return new PieceClass(owner, 0, 0);
    }

    _capturedPieceClass(type) {
        const classes = {
            Lance,
            ShogiKnight,
            SilverGeneral,
            GoldGeneral,
            ShogiKing,
            ShogiBishop,
            ShogiRook,
            ShogiPawn
        };
        return classes[type] || Lance;
    }

    canDropPiece(piece, tX, tY) {
        if (!piece || tX < 0 || tX >= this.sizeX || tY < 0 || tY >= this.sizeY) return false;
        if (this.pieces[tX][tY] !== null) return false;

        const type = piece.type;
        const owner = piece.color;

        if (type === "Lance" || type === "ShogiPawn") {
            if ((owner === "white" && tY === 0) || (owner === "black" && tY === this.sizeY - 1)) return false;
        }
        if (type === "ShogiKnight") {
            if ((owner === "white" && tY <= 1) || (owner === "black" && tY >= this.sizeY - 2)) return false;
        }
        if (type === "ShogiPawn") {
            for (let y = 0; y < this.sizeY; y++) {
                const existing = this.pieces[tX][y];
                if (existing && existing.color === owner && existing.type === "ShogiPawn") return false;
            }
        }

        this.pieces[tX][tY] = piece;
        piece.posX = tX;
        piece.posY = tY;
        const king = owner === "white" ? this.whiteKing : this.blackKing;
        const causesCheck = king ? king.isInCheck(this, this.previousMove) : false;
        this.pieces[tX][tY] = null;
        piece.posX = 0;
        piece.posY = 0;
        return !causesCheck;
    }

    placeCapturedPiece(tX, tY) {
        const capturedPiece = this.selectedHandPiece;
        if (!capturedPiece) return false;

        const owner = this.getCapturedOwner(capturedPiece);
        const piece = this.demoteCapturedPiece(capturedPiece, owner);
        if (!this.canDropPiece(piece, tX, tY)) return false;

        piece.posX = tX;
        piece.posY = tY;
        this.pieces[tX][tY] = piece;

        const capturedColor = capturedPiece.color;
        const hand = this.capturedPieces[capturedColor];
        const index = hand.indexOf(capturedPiece);
        if (index !== -1) hand.splice(index, 1);

        this.previousMove = [-1, -1, tX, tY, piece.type];
        this.selectedHandPiece = null;
        this.moves = [];
        this.turn *= -1;
        if (typeof this.onDrop === "function") this.onDrop(capturedPiece);
        this._notifyMove(this.previousMove, false);
        this.detectCheckmate(this.previousMove);
        return true;
    }

    movePieceWithoutValidation(move) {
        if (!move || !move[0]) return;

        const [fromX, fromY, toX, toY, type] = move[0];
        if (fromX !== -1) {
            super.movePieceWithoutValidation(move);
            return;
        }

        const owner = this.turn === 1 ? "white" : "black";
        const PieceClass = this._capturedPieceClass(type);
        const piece = new PieceClass(owner, toX, toY);
        if (this.pieces[toX]?.[toY] === null) {
            this.pieces[toX][toY] = piece;
        }
        this.turn *= -1;
        this.previousMove = move[0];
        this._notifyMove(this.previousMove, false);
        this.detectCheckmate(this.previousMove);
    }

    onClick(event) {
        if (!this.gameStarted || !this.selectedHandPiece) {
            return super.onClick(event);
        }

        const rect = event.target.getBoundingClientRect();
        const canvasX = event.clientX - rect.left;
        const canvasY = event.clientY - rect.top;
        let x = Math.floor((canvasX - this.posX) / this.tileSize);
        let y = Math.floor((canvasY - this.posY) / this.tileSize);

        if (this.clientColor !== "black") {
            x = this.sizeX - x - 1;
            y = this.sizeY - y - 1;
        }

        if (event.button !== 0 || x < 0 || x >= this.sizeX || y < 0 || y >= this.sizeY) return null;

        const placed = this.placeCapturedPiece(x, y);
        if (!placed) return null;

        this.previousX = x;
        this.previousY = y;
        return [this.previousMove, []];
    }
}
