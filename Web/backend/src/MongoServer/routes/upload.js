const express = require('express');
const router = express.Router();
const multer = require('multer');
const uploadController = require('../controllers/upload');
const verify = require('../controllers/verify');
const path = require('path');
const crypto = require('crypto');

const EXTENSIONS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'video/mp4': '.mp4' };

// Debug: Log current directory
console.log('Current directory:', __dirname);

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        let folderPath = path.resolve(__dirname, '../Assets/');

        if (req.originalUrl.includes('/avatars')) {
            folderPath = path.resolve(__dirname, '../Assets/avatars');
        } else if (req.originalUrl.includes('/movieAsset')) {
            folderPath = path.resolve(__dirname, '../Assets/movieAssets');
        }

        console.log("Folder path:", folderPath);


        cb(null, folderPath);
    },
    filename: (req, file, cb) => {
        // The name and extension come from us: a client-chosen ".html" would be served as a page
        cb(null, `${Date.now()}-${crypto.randomUUID()}${EXTENSIONS[file.mimetype]}`);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 200 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = file.mimetype in EXTENSIONS &&
            (file.mimetype !== 'video/mp4' || req.originalUrl.includes('/movieAsset'));
        cb(allowed ? null : new Error('Only PNG, JPG and MP4 files are allowed'), allowed);
    }
});

const adminOnly = (req, res, next) =>
    req.user.isAdmin ? next() : res.status(403).json({ message: 'Not authorized to upload movie files' });


// Define routes

// for user avatars
router.post('/avatars', verify, upload.single('file'), uploadController.uploadFile);

// for movie posters/backdrop/video
router.post('/movieAsset', verify, adminOnly, upload.fields([
    { name: 'poster_path', maxCount: 1 },
    { name: 'backdrop_path', maxCount: 1 },
    { name: 'trailer', maxCount: 1 }
]), uploadController.uploadFile);

// multer errors (wrong type, too large) are the client's mistake, not a server crash
router.use((err, req, res, next) => res.status(400).json({ message: err.message }));

module.exports = router;
