import { Order, type OrderStatus } from "../models/order.model.js";
import { MenuItem } from "../models/menuItem.model.js";
import { User } from "../models/user.model.js";
import { Coupon } from "../models/coupon.model.js";
import { HttpError } from "../middlewares/error.middleware.js";
import { validateCouponForSubtotal } from "./coupon.service.js";
import { createNotification } from "./notification.service.js";
import type { CreateOrderInput, DecideOrderInput } from "../validators/order.validator.js";

const ACTIVE_STATUSES: OrderStatus[] = ["pending", "accepted"];

export async function getCustomerOrders(customerId: string) {
  return Order.find({ customerId })
    .sort({ createdAt: -1 })
    .populate("itemId", "itemName images price category")
    .populate("vendorId", "name businessName image");
}

export async function createOrder(customerId: string, body: CreateOrderInput) {
  const item = await MenuItem.findById(body.itemId).populate("vendorId");
  if (!item) throw new HttpError(404, "Menu item not found");
  if (item.status !== "approved") {
    throw new HttpError(400, "This item is not available for ordering");
  }

  let vendorId = (item.vendorId as any)?._id ? (item.vendorId as any)._id : item.vendorId;
  let vendorEmail: string | null = (item.vendorId as any)?.email ?? null;

  if (!vendorId) {
    const fallbackVendor =
      (await User.findOne({ role: "vendor", isBlocked: { $ne: true } }).select("_id email")) ??
      (await User.findOne({ role: "admin" }).select("_id email"));
    if (!fallbackVendor) {
      throw new HttpError(400, "No active restaurant is available to fulfill this item");
    }
    vendorId = fallbackVendor._id;
    vendorEmail = fallbackVendor.email ?? null;
    await MenuItem.findByIdAndUpdate(item._id, { vendorId });
  }

  if (String(vendorId) === String(customerId)) {
    throw new HttpError(403, "You cannot order your own item");
  }

  // Duplicate active order check on same calendar day
  const dDate = new Date(body.deliveryDate);
  const startOfDay = new Date(dDate);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const endOfDay = new Date(dDate);
  endOfDay.setUTCHours(23, 59, 59, 999);

  const duplicate = await Order.findOne({
    customerId,
    itemId: body.itemId,
    deliveryDate: { $gte: startOfDay, $lte: endOfDay },
    status: { $in: ACTIVE_STATUSES },
  });
  if (duplicate) {
    throw new HttpError(409, "You already have an active order for this item on this delivery date");
  }

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  if (dDate.getTime() < startOfToday.getTime()) {
    throw new HttpError(400, "Delivery date cannot be in the past");
  }

  const quantity = Math.max(1, body.quantity || 1);
  const subtotalAmount = Math.round(item.price * quantity * 100) / 100;
  let discountAmount = 0;
  let totalAmount = subtotalAmount;
  let appliedCouponCode: string | null = null;

  if (body.couponCode && body.couponCode.trim()) {
    const validated = await validateCouponForSubtotal({
      code: body.couponCode,
      vendorId: String(vendorId),
      subtotal: subtotalAmount,
    });

    const incResult = await Coupon.updateOne(
      { _id: validated.coupon._id, usedCount: { $lt: validated.coupon.maxUses } },
      { $inc: { usedCount: 1 } }
    );
    if (incResult.modifiedCount === 0) {
      throw new HttpError(409, "This promo code has reached its maximum usage limit");
    }

    discountAmount = validated.discountAmount;
    totalAmount = validated.finalTotal;
    appliedCouponCode = validated.code;
  }

  // Customer orders are cash-on-delivery only. Online payment is reserved for
  // vendor subscriptions (see payment.service.ts).
  const order = await Order.create({
    itemId: item._id,
    vendorId,
    customerId,
    quantity,
    subtotalAmount,
    discountAmount,
    couponCode: appliedCouponCode,
    totalAmount,
    paymentMethod: "cod",
    paymentStatus: "unpaid",
    deliveryDate: body.deliveryDate,
    deliveryAddress: body.deliveryAddress,
    message: body.message,
    status: "pending",
  });

  void createNotification({
    userId: String(vendorId),
    title: "New Order Received",
    message: `New order for ${quantity}x ${item.itemName} ($${totalAmount.toFixed(2)}). Review and respond in Customer Orders.`,
    type: "order_placed",
    link: "/dashboard/vendor/orders",
    emailTo: vendorEmail,
  });

  return order;
}

export async function cancelOrder(orderId: string, customerId: string) {
  const order = await Order.findOne({ _id: orderId, customerId }).populate("itemId", "itemName");
  if (!order) throw new HttpError(404, "Order not found");
  if (order.status !== "pending") {
    throw new HttpError(409, `Only pending orders can be cancelled (current status: ${order.status})`);
  }
  order.status = "cancelled";
  await order.save();

  const itemName = (order.itemId as any)?.itemName || "Menu item";
  void createNotification({
    userId: String(order.vendorId),
    title: "Order Cancelled",
    message: `A customer cancelled their pending order for ${itemName}.`,
    type: "order_cancelled",
    link: "/dashboard/vendor/orders",
  });

  return order;
}

export async function getVendorOrders(vendorId: string) {
  return Order.find({ vendorId })
    .sort({ createdAt: -1 })
    .populate("itemId", "itemName images price")
    .populate("customerId", "name email image");
}

export async function decideOrder(
  orderId: string,
  actor: { _id: string; role?: string },
  decision: DecideOrderInput
) {
  const isAdmin = actor.role === "admin";
  const order = isAdmin
    ? await Order.findById(orderId)
    : await Order.findOne({ _id: orderId, vendorId: actor._id });

  if (!order) throw new HttpError(404, "Order not found");
  if (!isAdmin && order.status !== "pending") {
    throw new HttpError(
      409,
      `This order has already been ${order.status} — it can only be decided once`
    );
  }
  if (!isAdmin && !["accepted", "rejected"].includes(decision.status)) {
    throw new HttpError(400, "Vendors can only accept or reject orders");
  }
  order.status = decision.status;
  await order.save();

  if (decision.status === "accepted" || decision.status === "rejected") {
    const populated = await Order.findById(order._id)
      .populate("itemId", "itemName")
      .populate("customerId", "email");
    const itemName = (populated?.itemId as any)?.itemName || "your pizza order";
    const customerEmail = (populated?.customerId as any)?.email ?? null;
    const isAccepted = decision.status === "accepted";

    void createNotification({
      userId: String(order.customerId),
      title: isAccepted ? "Order Accepted" : "Order Rejected",
      message: isAccepted
        ? `Great news! Your order for ${itemName} has been accepted and is being prepared.`
        : `Your order for ${itemName} was rejected by the restaurant.`,
      type: isAccepted ? "order_accepted" : "order_rejected",
      link: "/dashboard/customer/orders",
      emailTo: customerEmail,
    });
  }

  return order;
}

export async function getOrderStats(actor: {
  _id: string;
  role: "customer" | "vendor" | "admin";
}) {
  const { _id, role } = actor;

  if (role === "customer") {
    const all = await Order.countDocuments({ customerId: _id });
    const [pending, accepted, rejected, cancelled] = await Promise.all(
      (["pending", "accepted", "rejected", "cancelled"] as OrderStatus[]).map((s) =>
        Order.countDocuments({ customerId: _id, status: s })
      )
    );
    return { total: all, pending, accepted, rejected, cancelled };
  }

  if (role === "vendor") {
    const all = await Order.countDocuments({ vendorId: _id });
    const [pending, accepted, rejected] = await Promise.all(
      (["pending", "accepted", "rejected"] as OrderStatus[]).map((s) =>
        Order.countDocuments({ vendorId: _id, status: s })
      )
    );
    return { total: all, pending, accepted, rejected };
  }

  if (role === "admin") {
    const [total, pending, accepted, rejected, cancelled] = await Promise.all([
      Order.countDocuments({}),
      Order.countDocuments({ status: "pending" }),
      Order.countDocuments({ status: "accepted" }),
      Order.countDocuments({ status: "rejected" }),
      Order.countDocuments({ status: "cancelled" }),
    ]);
    return { total, pending, accepted, rejected, cancelled };
  }

  throw new HttpError(403, "Forbidden");
}

export async function getOrderById(
  id: string,
  actor: { _id: string; role: "customer" | "vendor" | "admin" }
) {
  const order = await Order.findById(id)
    .populate("itemId", "itemName images price category")
    .populate("vendorId", "name businessName image")
    .populate("customerId", "name email image");
  if (!order) throw new HttpError(404, "Order not found");

  const uid = actor._id;
  const customerId = (order.customerId as unknown as { _id?: unknown })?._id ?? order.customerId;
  const vendorId = (order.vendorId as unknown as { _id?: unknown })?._id ?? order.vendorId;
  if (
    actor.role !== "admin" &&
    String(customerId) !== uid &&
    String(vendorId) !== uid
  ) {
    throw new HttpError(403, "You do not have access to this order");
  }
  return order;
}
