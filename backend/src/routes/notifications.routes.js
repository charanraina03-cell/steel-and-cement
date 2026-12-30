const express = require('express');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { ok } = require('../utils/response');
const {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require('../services/notification.service');

const router = express.Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const items = await listNotifications(req.user);
    const unreadCount = items.filter((n) => !n.is_read).length;
    ok(res, { items, unreadCount });
  })
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    await markNotificationRead(Number(req.params.id), req.user);
    ok(res, null, 'Notification marked as read');
  })
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await markAllNotificationsRead(req.user);
    ok(res, null, 'All notifications marked as read');
  })
);

module.exports = router;
