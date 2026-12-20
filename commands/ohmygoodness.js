
const {
  SlashCommandBuilder,
  AttachmentBuilder
} = require('discord.js');

const {
  createCanvas,
  loadImage
} = require('@napi-rs/canvas');

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;

    if (
      ctx.measureText(testLine).width > maxWidth &&
      line
    ) {
      lines.push(line);
      line = word;
    } else {
      line = testLine;
    }
  }

  if (line) lines.push(line);

  return lines;
}

function fitText(ctx, text, maxWidth, maxHeight) {
  let best = null;

  for (let size = 200; size >= 12; size -= 2) {
    ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`;

    const lines = wrapText(ctx, text, maxWidth);
    const lineHeight = size * 1.05;
    const totalHeight = lines.length * lineHeight;

    const fits =
      totalHeight <= maxHeight &&
      lines.every(line =>
        ctx.measureText(line).width <= maxWidth
      );

    if (fits) {
      best = { size, lines, lineHeight, totalHeight };
      break;
    }
  }

  return best || {
    size: 12,
    lines: [text],
    lineHeight: 13,
    totalHeight: 13
  };
}

function drawMemeText(ctx, text, y, height, width) {
  const padding = width * 0.05;

  const fitted = fitText(
    ctx,
    text,
    width - padding * 2,
    height - padding * 2
  );

  ctx.save();

  ctx.font = `900 ${fitted.size}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, fitted.size * 0.09);
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#ffffff';

  const startY =
    y + (height - fitted.totalHeight) / 2 +
    fitted.lineHeight / 2;

  fitted.lines.forEach((line, index) => {
    const lineY = startY + index * fitted.lineHeight;

    ctx.strokeText(line, width / 2, lineY);
    ctx.fillText(line, width / 2, lineY);
  });

  ctx.restore();
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ohmygoodness')
    .setDescription('Turn an image into an OH MY GOODNESS reaction meme!')
    .addAttachmentOption(option =>
      option
        .setName('image')
        .setDescription('Upload an image for your reaction meme.')
        .setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply();

    const attachment = interaction.options.getAttachment('image', true);

    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/webp'
    ];

    if (!allowedTypes.includes(attachment.contentType)) {
      return interaction.editReply(
        'Please upload a PNG, JPG or WEBP image!'
      );
    }

    if (attachment.size > 8 * 1024 * 1024) {
      return interaction.editReply(
        'That image is too large! Please use an image under 8 MB.'
      );
    }

    const response = await fetch(attachment.url);

    if (!response.ok) {
      throw new Error('Could not download the uploaded image.');
    }

    const imageBuffer = Buffer.from(
      await response.arrayBuffer()
    );

    const image = await loadImage(imageBuffer);

    if (
      image.width > 4096 ||
      image.height > 4096 ||
      image.width * image.height > 16000000
    ) {
      return interaction.editReply(
        'That image has dimensions that are too large!'
      );
    }

    const canvas = createCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d');

    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    const captionHeight = canvas.height * 0.22;

    drawMemeText(
      ctx,
      'OH MY',
      0,
      captionHeight,
      canvas.width
    );

    drawMemeText(
      ctx,
      'GOODNESS',
      canvas.height - captionHeight,
      captionHeight,
      canvas.width
    );

    const imageBufferOutput = canvas.toBuffer('image/png');

    const output = new AttachmentBuilder(imageBufferOutput, {
      name: 'oh-my-goodness.png'
    });

    await interaction.editReply({
      files: [output]
    });
  }
};
