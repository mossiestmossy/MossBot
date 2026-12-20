
const {
  SlashCommandBuilder,
  AttachmentBuilder
} = require('discord.js');

const {
  createCanvas,
  loadImage
} = require('@napi-rs/canvas');

function wrapText(ctx, text, maxWidth) {
  const lines = [];

  for (const word of text.trim().split(/\s+/)) {
    let remaining = word;

    while (remaining.length > 0) {
      let part = '';

      for (const character of remaining) {
        if (
          ctx.measureText(part + character).width > maxWidth &&
          part
        ) {
          break;
        }
        part += character;
      }

      if (!part) part = remaining[0];

      const currentLine = lines.length
        ? lines[lines.length - 1]
        : '';

      const testLine = currentLine
        ? `${currentLine} ${part}`
        : part;

      if (ctx.measureText(testLine).width <= maxWidth) {
        if (lines.length) {
          lines[lines.length - 1] = testLine;
        } else {
          lines.push(testLine);
        }
      } else {
        lines.push(part);
      }

      remaining = remaining.slice(part.length);
    }
  }

  return lines;
}

function fitText(ctx, text, maxWidth, maxHeight) {
  let best = null;

  for (let size = 160; size >= 8; size -= 1) {
    ctx.font = `bold ${size}px Arial`;

    const lines = wrapText(ctx, text, maxWidth);
    const lineHeight = size * 1.2;
    const totalHeight = lines.length * lineHeight;

    if (
      totalHeight <= maxHeight &&
      lines.every(line =>
        ctx.measureText(line).width <= maxWidth
      )
    ) {
      best = { size, lines, lineHeight, totalHeight };
      break;
    }
  }

  return best || {
    size: 8,
    lines: [text],
    lineHeight: 9.6,
    totalHeight: 9.6
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mossysays')
    .setDescription('Make Mossy say something!')
    .addStringOption(option =>
      option
        .setName('message')
        .setDescription('What should Mossy say?')
        .setRequired(true)
        .setMaxLength(2000)
    ),

  async execute(interaction) {
    await interaction.deferReply();

    const message = interaction.options.getString('message', true);

    const template = await loadImage('./template.png');

    const canvas = createCanvas(
      template.width,
      template.height
    );

    const ctx = canvas.getContext('2d');

    ctx.drawImage(template, 0, 0);

    // Speech bubble position
    const bubble = {
      x: template.width * 0.04,
      y: template.height * 0.12,
      width: template.width * 0.32,
      height: template.height * 0.55
    };

    const paddingX = bubble.width * 0.08;
    const paddingY = bubble.height * 0.08;

    const textX = bubble.x + paddingX;
    const textY = bubble.y + paddingY;

    const textWidth = bubble.width - paddingX * 2;
    const textHeight = bubble.height - paddingY * 2;

    const fitted = fitText(
      ctx,
      message,
      textWidth,
      textHeight
    );

    ctx.save();

    ctx.beginPath();
    ctx.rect(textX, textY, textWidth, textHeight);
    ctx.clip();

    ctx.font = `bold ${fitted.size}px Arial`;
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const startY =
      textY + (textHeight - fitted.totalHeight) / 2;

    fitted.lines.forEach((line, index) => {
      ctx.fillText(
        line,
        textX,
        startY + index * fitted.lineHeight
      );
    });

    ctx.restore();

    const imageBuffer = canvas.toBuffer('image/png');

    const attachment = new AttachmentBuilder(imageBuffer, {
      name: 'mossy.png'
    });

    await interaction.editReply({
      files: [attachment]
    });
  }
};
