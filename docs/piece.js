/**
 * Base Piece class - all chess pieces inherit from this
 */
export class Piece {
    constructor(type, color, posX, posY) {
        this.type = type;
        this.color = color;
        this.posX = posX;
        this.posY = posY;

        // Load sprite image
        this.image = new Image();
        if ("Sprites/" + type + ".png") {
            this.image.src = "Sprites/" + type + ".png";
        }
    }

    /**
     * Gets valid moves for this piece (implemented by subclasses)
     */
    getMoves(board, previousMove) {
        return [];
    }

    /**
     * Draws the piece on the canvas
     */
    draw(ctx, size, lightColor, darkColor, clientColor, boardSizeX, boardSizeY, boardOffsetX, boardOffsetY, tileSize) {
        if (!this.image.complete) return;

        // Choose tint color based on piece color
        const tintColor = this.setAlpha(
            this.color === "white" ? lightColor : darkColor,
            1
        );

        const dpr = window.devicePixelRatio || 1;

        // Get actual sprite dimensions
        const spriteW = this.image.naturalWidth;
        const spriteH = this.image.naturalHeight;
        const spriteKey = `${this.image.currentSrc || this.image.src}:${spriteW}:${spriteH}:${tileSize}:${dpr}:${tintColor}`;
        let tintedSprite = this.tintedSprite;

        if (!tintedSprite || this.tintedSpriteKey !== spriteKey) {
            tintedSprite = document.createElement("canvas");
            tintedSprite.width = tileSize * dpr;
            tintedSprite.height = tileSize * dpr;
            const offCtx = tintedSprite.getContext("2d");

            offCtx.scale(dpr, dpr);
            offCtx.imageSmoothingEnabled = false;
            offCtx.drawImage(
                this.image,
                0, 0, spriteW, spriteH,
                0, 0, tileSize, tileSize
            );

            offCtx.fillStyle = tintColor;
            offCtx.globalCompositeOperation = "multiply";
            offCtx.fillRect(0, 0, tileSize, tileSize);
            offCtx.globalCompositeOperation = "destination-in";
            offCtx.drawImage(
                this.image,
                0, 0, spriteW, spriteH,
                0, 0, tileSize, tileSize
            );
            offCtx.globalCompositeOperation = "source-over";

            this.tintedSprite = tintedSprite;
            this.tintedSpriteKey = spriteKey;
        }

        ctx.imageSmoothingEnabled = false;

        // Calculate board position (flip for white's perspective)
        let drawX, drawY;
        if (clientColor === "black") {
            drawX = this.posX * tileSize;
            drawY = this.posY * tileSize;
        } else {
            drawX = (boardSizeX - 1 - this.posX) * tileSize;
            drawY = (boardSizeY - 1 - this.posY) * tileSize;
        }

        // Add board offset
        drawX += boardOffsetX;
        drawY += boardOffsetY;

        // Give the piece a small contact shadow so it reads above the board.
        const shakeDuration = 240;
        let shakeElapsed = this.shakeStartedAt
            ? performance.now() - this.shakeStartedAt
            : shakeDuration;
        if (shakeElapsed >= shakeDuration) {
            this.shakeStartedAt = null;
            shakeElapsed = shakeDuration;
        }
        const shakeProgress = shakeElapsed / shakeDuration;
        const easeInOut = progress => progress * progress * (3 - 2 * progress);
        const shakeAngle = 3 * Math.PI / 180;
        let shakeRotation = 0;
        if (shakeProgress < 0.35) {
            shakeRotation = -shakeAngle * easeInOut(shakeProgress / 0.35);
        } else if (shakeProgress < 0.7) {
            const progress = easeInOut((shakeProgress - 0.35) / 0.35);
            shakeRotation = shakeAngle * (2 * progress - 1);
        } else if (shakeProgress < 1) {
            shakeRotation = shakeAngle * (1 - easeInOut((shakeProgress - 0.7) / 0.3));
        }

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.4)";
        ctx.shadowBlur = Math.max(2, tileSize * 0.045);
        ctx.shadowOffsetY = Math.max(2, tileSize * 0.035);
        ctx.translate(drawX + tileSize / 2, drawY + tileSize / 2);
        ctx.rotate(shakeRotation);
        ctx.drawImage(tintedSprite, -tileSize / 2, -tileSize / 2, tileSize, tileSize);
        ctx.restore();
    }

    /**
     * Moves this piece to a new position
     */
    move(tX, tY, pieces, previousMove) {
        pieces[tX][tY] = this;
        pieces[this.posX][this.posY] = null;
        this.posX = tX;
        this.posY = tY;
    }

    /**
     * Returns character representation of this piece for board syncing
     */
    getTypeChar() {
        return '-';
    }

    /**
     * Utility to set alpha channel of RGBA color
     */
    setAlpha(rgbaString, newAlpha) {
        return rgbaString.replace(
            /rgba\((\d+),\s*(\d+),\s*(\d+),\s*[\d.]+\)/,
            `rgba($1, $2, $3, ${newAlpha})`
        );
    }
}