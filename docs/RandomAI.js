
export class RandomAI {
    constructor(board, color) {
        this.board = board;
        this.color = color;
    }

    move(){
        const currentColor = this.board.turn === 1 ? "white" : "black";
        if (currentColor !== this.color) return;

        let moves = this.board.getAllMoves(this.color);

        if(moves.length == 0){
            this.board.detectCheckmate(this.board.previousMove);
            return
        }

        let [fX, fY, tX, tY, previous] = moves[Math.floor(Math.random() * (moves.length))];

        const piece = this.board.pieces[fX][fY];
        if (piece) piece.isAIControlled = true;

        this.board.moves = [[tX, tY]];
        const moved = this.board.movePiece(fX, fY, tX, tY, previous);
        this.board.moves = [];
        console.log(moved);
        if (moved && this.board.continuingCapture) this.move();
    }
}