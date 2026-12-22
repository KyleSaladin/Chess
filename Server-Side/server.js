import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { randomUUID } from 'node:crypto';

const app = express();

app.get("/", (req, res) => {
    res.send("Server is running");
});

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const supportedVariants = new Set([
    "Chess",
    "PowChess",
    "Shogi",
    "Checkers",
    "DoubleCheckers",
    "CannibalChess1",
    "CannibalChess3",
    "NopeChess1",
    "NopeChess3"
]);
const waitingPlayers = new Map();

function removeFromMatchmaking(socket) {
    const variant = socket.data.matchmakingVariant;
    if (!variant) return;

    const queue = waitingPlayers.get(variant);
    if (queue) {
        const index = queue.indexOf(socket.id);
        if (index !== -1) queue.splice(index, 1);
        if (queue.length === 0) waitingPlayers.delete(variant);
    }

    socket.data.matchmakingVariant = null;
}

async function pairPlayers(whitePlayer, blackPlayer, variant) {
    const roomId = `match-${variant}-${randomUUID()}`;
    whitePlayer.data.roomId = roomId;
    whitePlayer.data.color = "white";
    blackPlayer.data.roomId = roomId;
    blackPlayer.data.color = "black";

    await Promise.all([
        whitePlayer.join(roomId),
        blackPlayer.join(roomId)
    ]);

    whitePlayer.emit("assignColor", "white");
    blackPlayer.emit("assignColor", "black");
    whitePlayer.emit("matchFound", { variant });
    blackPlayer.emit("matchFound", { variant });
    io.to(roomId).emit("startGame");
    io.to(roomId).emit("requestBoardPosition");
}

io.on("connection", (socket) => {
    socket.on("joinRoom", (roomId) => {
        removeFromMatchmaking(socket);
        socket.join(roomId);
        socket.data.roomId = roomId;

        const room = io.sockets.adapter.rooms.get(roomId);
        const numPlayers = room ? room.size : 0;

        let color;
        if (numPlayers === 1) {
            color = "white";
        } else if (numPlayers === 2) {
            color = "black";
            io.to(roomId).emit("startGame");
        } else {
            color = "spectator";
        }

        socket.data.color = color;
        socket.emit("assignColor", color);

        if (color !== "spectator") {
            io.to(roomId).emit("requestBoardPosition");
        }

        console.log("A user connected");
    });

    socket.on("findMatch", async (variant) => {
        if (socket.data.roomId) {
            socket.emit("matchmakingError", "Leave your current room before searching.");
            return;
        }
        if (typeof variant !== "string" || !supportedVariants.has(variant)) {
            socket.emit("matchmakingError", "That game variant is not available for matchmaking.");
            return;
        }

        removeFromMatchmaking(socket);
        const queue = waitingPlayers.get(variant) || [];
        let opponent = null;

        while (queue.length > 0 && !opponent) {
            const waitingSocketId = queue.shift();
            const candidate = io.sockets.sockets.get(waitingSocketId);
            if (candidate?.connected &&
                candidate.data.matchmakingVariant === variant &&
                !candidate.data.roomId) {
                opponent = candidate;
                candidate.data.matchmakingVariant = null;
            }
        }

        if (queue.length === 0) {
            waitingPlayers.delete(variant);
        } else {
            waitingPlayers.set(variant, queue);
        }

        if (opponent) {
            socket.data.matchmakingVariant = null;
            await pairPlayers(opponent, socket, variant);
            return;
        }

        const waitingQueue = waitingPlayers.get(variant) || [];
        waitingQueue.push(socket.id);
        waitingPlayers.set(variant, waitingQueue);
        socket.data.matchmakingVariant = variant;
        socket.emit("matchmakingWaiting", { variant });
    });

    socket.on("cancelMatchmaking", () => {
        removeFromMatchmaking(socket);
        socket.emit("matchmakingCancelled");
    });

    socket.on("move", (data) => {
        if (!socket.data.roomId) return;
        socket.to(socket.data.roomId).emit("updateBoard", data);
    });

    socket.on("returnBoardPosition", (data) => {
        if (!socket.data.roomId) return;
        socket.to(socket.data.roomId).emit("retrieveBoardPosition", data);
    });

    socket.on("disconnectUser", () => {
        socket.disconnect(true);
    });

    socket.on("disconnect", () => {
        removeFromMatchmaking(socket);

        const roomId = socket.data.roomId;
        const color = socket.data.color;

        console.log(`User disconnected: ${color} in room ${roomId}`);

        if (!roomId) return;

        // If a player (white or black) disconnects, end the room
        if (color === "white" || color === "black") {
            console.log("Player disconnected — ending room:", roomId);

            // Notify everyone in the room
            io.to(roomId).emit("roomClosed");

            // Kick everyone out of the room
            const room = io.sockets.adapter.rooms.get(roomId);
            if (room) {
                for (const socketId of room) {
                    const s = io.sockets.sockets.get(socketId);
                    if (s) {
                        s.leave(roomId);
                        s.data.roomId = null;
                        s.data.color = null;
                    }
                }
            }
        }
    });
});


const PORT = 3000;
server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running on port ${PORT}`);
});