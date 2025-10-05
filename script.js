const plaintext = document.getElementById('plaintext');
const wrapsSlider = document.getElementById('wraps');
const wrapValue = document.getElementById('wrapValue');
const cipherBtn = document.getElementById('encrypt');
const decipherBtn = document.getElementById('decrypt');
const resetBtn = document.getElementById('reset');
const modeLabel = document.getElementById('mode');
const output = document.getElementById('ciphertext');
const matrixLayer = document.querySelector('.matrix');
const stripSpacesToggle = document.getElementById('stripSpaces');
const autoPadToggle = document.getElementById('autoPad');
const padCharInput = document.getElementById('padChar');
const gridContainer = document.getElementById('grid');
const gridMeta = document.getElementById('gridMeta');
const copyBtn = document.getElementById('copy');

const defaultMessage = 'output will appear here...';
let lastMode = 'idle';
let lastGridDescriptor = null;

// Menormalkan karakter padding supaya input kosong otomatis jadi 'X'.
function sanitizePadChar(value) {
  if (!value) {
    return 'X';
  }
  return value.trim().charAt(0) || 'X';
}

// Opsional: hilangkan spasi sebelum dililit agar mirip praktik klasik.
function preprocessText(text, shouldStrip) {
  if (!shouldStrip) {
    return { processed: text, stripped: false };
  }
  const processed = text.replace(/\s+/g, '');
  return { processed, stripped: processed.length !== text.length };
}

// Susun array 2D berisi plaintext yang ditulis per baris selebar nilai wrap.
function buildPlainGrid(text, wraps, autoPad, padChar) {
  if (!text || wraps < 2) {
    return {
      grid: [],
      rows: 0,
      wraps,
      text,
      paddedCells: 0,
      autopadUsed: false,
    };
  }

  const chars = Array.from(text);
  const rows = Math.ceil(chars.length / wraps);
  const totalCells = rows * wraps;
  let paddedCells = 0;

  if (autoPad && chars.length < totalCells) {
    const filler = padChar || 'X';
    const deficit = totalCells - chars.length;
    paddedCells = deficit;
    for (let i = 0; i < deficit; i += 1) {
      chars.push(filler);
    }
  }

  const grid = [];
  for (let row = 0; row < rows; row += 1) {
    const rowData = [];
    for (let col = 0; col < wraps; col += 1) {
      const index = row * wraps + col;
      rowData.push(index < chars.length ? chars[index] : '');
    }
    grid.push(rowData);
  }

  return {
    grid,
    rows,
    wraps,
    text: chars.join(''),
    paddedCells,
    autopadUsed: autoPad && paddedCells > 0,
  };
}

// Baca grid per kolom untuk menghasilkan ciphertext Scytale.
function scytaleEncrypt(text, wraps, options) {
  const { autoPad, padChar } = options;
  const pad = sanitizePadChar(padChar);
  const { grid, rows, paddedCells, autopadUsed } = buildPlainGrid(text, wraps, autoPad, pad);

  let cipher = '';
  for (let col = 0; col < wraps; col += 1) {
    for (let row = 0; row < rows; row += 1) {
      const char = grid[row]?.[col];
      if (char) {
        cipher += char;
      }
    }
  }

  return {
    cipher,
    grid,
    rows,
    wraps,
    paddedCells,
    autopadUsed,
  };
}

// Bangun ulang grid dari ciphertext agar pembacaan baris mengembalikan plaintext.
function scytaleDecrypt(text, wraps) {
  if (!text || wraps < 2) {
    return {
      plaintext: text,
      grid: [],
      rows: 0,
      wraps,
    };
  }

  const length = text.length;
  const rows = Math.ceil(length / wraps);
  const remainder = length % wraps;

  const columnHeights = new Array(wraps).fill(rows - 1);
  if (rows === 1 || remainder === 0) {
    columnHeights.fill(rows);
  } else {
    for (let col = 0; col < wraps; col += 1) {
      columnHeights[col] = col < remainder ? rows : rows - 1;
    }
  }

  const columns = [];
  let pointer = 0;
  for (let col = 0; col < wraps; col += 1) {
    const height = columnHeights[col];
    columns[col] = text.slice(pointer, pointer + height).split('');
    pointer += height;
  }

  const grid = Array.from({ length: rows }, () => Array(wraps).fill(''));
  let plaintextResult = '';

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < wraps; col += 1) {
      const column = columns[col];
      const char = column[row] ?? '';
      if (char) {
        plaintextResult += char;
      }
      grid[row][col] = char;
    }
  }

  return {
    plaintext: plaintextResult,
    grid,
    rows,
    wraps,
  };
}

// Perbarui tampilan konsol dan simpan mode yang sedang aktif.
function updateOutput(text, mode) {
  const displayText = text || defaultMessage;
  output.dataset.text = displayText;
  output.textContent = displayText;
  modeLabel.textContent = mode;
  lastMode = mode;
  triggerGlitch(displayText);
}

function triggerGlitch(displayText) {
  output.classList.remove('glitching');
  void output.offsetWidth;
  if (displayText === defaultMessage) {
    return;
  }
  if (displayText && displayText.trim()) {
    output.classList.add('glitching');
    setTimeout(() => output.classList.remove('glitching'), 1200);
  }
}

// Susun metadata deskriptif untuk status visualizer.
function formatGridMeta(info) {
  if (!info) {
    return 'waiting for instructions...';
  }
  const { rows, wraps, paddedCells = 0, autopadUsed = false, totalChars, note } = info;
  let meta = `${lastMode} :: rows ${rows} × wraps ${wraps}`;
  if (autopadUsed && paddedCells > 0) {
    meta += ` · padded +${paddedCells}`;
  }
  if (typeof totalChars === 'number') {
    meta += ` · grid cells ${totalChars}`;
  }
  if (note) {
    meta += ` · ${note}`;
  }
  return meta;
}

// Gambar representasi grid saat ini di panel visualizer.
function renderGrid(grid, wraps, descriptor) {
  const info = descriptor || {};
  gridContainer.innerHTML = '';

  if (!grid.length) {
    const span = document.createElement('span');
    span.className = 'placeholder';
    span.textContent = 'Cipher grid will render here after you run cipher or decipher.';
    gridContainer.appendChild(span);
    lastGridDescriptor = null;
    gridMeta.textContent = formatGridMeta(null);
    return;
  }

  const fragment = document.createDocumentFragment();
  grid.forEach((row, rowIndex) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'grid-row';
    row.forEach((char, colIndex) => {
      const cell = document.createElement('span');
      cell.className = 'grid-cell';
      if (!char) {
        cell.classList.add('empty');
        cell.textContent = '·';
      } else if (char === ' ') {
        cell.classList.add('space');
        cell.textContent = '␠';
      } else {
        cell.textContent = char;
      }
      if (rowIndex === 0) {
        cell.dataset.column = colIndex + 1;
      }
      rowEl.appendChild(cell);
    });
    fragment.appendChild(rowEl);
  });
  gridContainer.appendChild(fragment);

  const rows = info.rows ?? grid.length;
  const totalChars = info.totalChars ?? rows * wraps;
  lastGridDescriptor = {
    rows,
    wraps,
    paddedCells: info.paddedCells ?? 0,
    autopadUsed: info.autopadUsed ?? false,
    totalChars,
    note: info.note || '',
  };

  gridMeta.textContent = formatGridMeta(lastGridDescriptor);
}

// Jalankan proses enkripsi dengan opsi terpilih lalu tampilkan hasilnya.
function handleCipher() {
  const rawText = plaintext.value;
  if (!rawText.trim()) {
    updateOutput('feed me a strip to wrap.', 'idle');
    renderGrid([], Number(wrapsSlider.value));
    return;
  }
  const wraps = Number(wrapsSlider.value);
  const autoPad = autoPadToggle.checked;
  const padChar = padCharInput.value;
  const stripConfig = preprocessText(rawText, stripSpacesToggle.checked);
  const text = stripConfig.processed;

  if (!text.length) {
    updateOutput('message becomes empty after stripping whitespace.', 'idle');
    renderGrid([], wraps);
    return;
  }

  const { cipher, grid, rows, paddedCells, autopadUsed } = scytaleEncrypt(text, wraps, { autoPad, padChar });
  const noteParts = [];
  if (stripConfig.stripped) {
    noteParts.push('whitespace stripped');
  }
  if (autopadUsed && paddedCells > 0) {
    noteParts.push(`pad +${paddedCells}`);
  }
  updateOutput(cipher, `cipher :: wraps ${wraps}`);
  renderGrid(grid, wraps, {
    rows,
    paddedCells,
    autopadUsed,
    totalChars: grid.length * wraps,
    note: noteParts.join(' · '),
  });
}

// Jalankan proses dekripsi dan tampilkan grid hasil rekontruksi.
function handleDecipher() {
  const rawText = plaintext.value;
  if (!rawText.trim()) {
    updateOutput('paste wrapped text to decode first.', 'idle');
    renderGrid([], Number(wrapsSlider.value));
    return;
  }
  const wraps = Number(wrapsSlider.value);
  const stripConfig = preprocessText(rawText, stripSpacesToggle.checked);
  const text = stripConfig.processed;

  if (!text.length) {
    updateOutput('ciphertext becomes empty after stripping whitespace.', 'idle');
    renderGrid([], wraps);
    return;
  }

  const { plaintext: plain, grid, rows } = scytaleDecrypt(text, wraps);
  const noteParts = [];
  if (stripConfig.stripped) {
    noteParts.push('whitespace stripped');
  }
  updateOutput(plain, `decipher :: wraps ${wraps}`);
  renderGrid(grid, wraps, {
    rows,
    paddedCells: 0,
    autopadUsed: false,
    totalChars: grid.length * wraps,
    note: noteParts.join(' · '),
  });
}

// Kembalikan lab ke kondisi awal dan bersihkan keluaran.
function handleReset() {
  plaintext.value = '';
  wrapsSlider.value = 6;
  stripSpacesToggle.checked = true;
  autoPadToggle.checked = false;
  padCharInput.value = 'X';
  padCharInput.disabled = true;
  padCharInput.classList.add('disabled');
  syncWrapValue();
  updateOutput(defaultMessage, 'idle');
  renderGrid([], Number(wrapsSlider.value));
}

// Sinkronkan angka wrap yang tampil dengan posisi slider.
function syncWrapValue() {
  const value = wrapsSlider.value;
  wrapValue.textContent = value.padStart ? value.padStart(2, '0') : value;
}

// Salin keluaran saat ini ke clipboard dan beri umpan balik status.
function handleCopy() {
  const text = output.textContent;
  if (!text || text === defaultMessage) {
    gridMeta.textContent = 'nothing to copy just yet...';
    return;
  }
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      gridMeta.textContent = 'ciphertext copied to clipboard.';
      setTimeout(() => {
        gridMeta.textContent = formatGridMeta(lastGridDescriptor);
      }, 1800);
    }).catch(() => {
      gridMeta.textContent = 'clipboard permission denied.';
    });
  } else {
    gridMeta.textContent = 'clipboard API unavailable.';
  }
}

cipherBtn.addEventListener('click', handleCipher);
decipherBtn.addEventListener('click', handleDecipher);
resetBtn.addEventListener('click', handleReset);
copyBtn.addEventListener('click', handleCopy);

wrapsSlider.addEventListener('input', () => {
  syncWrapValue();
  if (modeLabel.textContent.startsWith('cipher')) {
    handleCipher();
  } else if (modeLabel.textContent.startsWith('decipher')) {
    handleDecipher();
  }
});

autoPadToggle.addEventListener('change', () => {
  const enabled = autoPadToggle.checked;
  padCharInput.disabled = !enabled;
  padCharInput.classList.toggle('disabled', !enabled);
  if (!enabled) {
    gridMeta.textContent = 'padding disabled — last row may be shorter.';
  } else {
    gridMeta.textContent = formatGridMeta(lastGridDescriptor);
  }
});

stripSpacesToggle.addEventListener('change', () => {
  if (stripSpacesToggle.checked) {
    gridMeta.textContent = 'whitespace will be stripped before wrapping.';
  } else {
    gridMeta.textContent = formatGridMeta(lastGridDescriptor);
  }
});

padCharInput.addEventListener('input', () => {
  padCharInput.value = sanitizePadChar(padCharInput.value);
});

plaintext.addEventListener('keydown', event => {
  if (event.ctrlKey && event.key.toLowerCase() === 'enter') {
    event.preventDefault();
    handleCipher();
  }
});

// Buat deretan karakter acak untuk animasi latar matriks.
function randomGlyph(count) {
  const glyphs = '01#{}<>[]/\\|=+*^%$@ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < count; i += 1) {
    result += glyphs[Math.floor(Math.random() * glyphs.length)];
  }
  return result;
}

// Isi latar matrix effect dengan stream glyph acak berkecepatan berbeda.
function buildMatrix() {
  const totalColumns = Math.ceil(window.innerWidth / 140) * 2;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < totalColumns; i += 1) {
    const span = document.createElement('span');
    span.textContent = randomGlyph(18 + Math.floor(Math.random() * 16));
    span.style.animationDelay = `${Math.random() * -4}s`;
    span.style.animationDuration = `${4 + Math.random() * 5}s`;
    fragment.appendChild(span);
  }
  matrixLayer.innerHTML = '';
  matrixLayer.appendChild(fragment);
}

setInterval(() => {
  const spans = matrixLayer.querySelectorAll('span');
  if (!spans.length) {
    return;
  }
  const index = Math.floor(Math.random() * spans.length);
  spans[index].textContent = randomGlyph(12 + Math.floor(Math.random() * 10));
}, 1800);

window.addEventListener('resize', buildMatrix);

buildMatrix();
handleReset();
