const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { AppError } = require('./errorHandler');

const uploadDir = path.join(__dirname, '../../uploads/products');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, safeName);
  },
});

const allowedMime = new Set(['image/jpeg', 'image/png', 'image/webp']);

const uploadProductImage = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!allowedMime.has(file.mimetype)) {
      return cb(new AppError('Only JPG, PNG, and WEBP images are allowed', 400));
    }
    cb(null, true);
  },
});

module.exports = { uploadProductImage };
