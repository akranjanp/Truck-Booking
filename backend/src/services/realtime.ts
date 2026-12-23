import { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function setIO(io: SocketIOServer): void {
  ioInstance = io;
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitEvent(rooms: string | string[], event: string, payload: unknown): void {
  if (!ioInstance) return;
  const targets = Array.isArray(rooms) ? rooms : [rooms];
  for (const room of targets) {
    ioInstance.to(room).emit(event, payload);
  }
}

export function broadcastBookingUpdate(booking: Record<string, unknown>, event = 'booking:updated'): void {
  if (!ioInstance) return;
  const rooms = ['admin', 'owners'];
  if (booking.id) rooms.push(`booking:${booking.id}`);
  if (booking.booking_code) rooms.push(`track:${booking.booking_code}`);
  if (booking.customer_id) rooms.push(`user:${booking.customer_id}`);
  if (booking.owner_id) rooms.push(`user:${booking.owner_id}`);
  if (booking.driver_id) rooms.push(`user:${booking.driver_id}`);
  emitEvent(rooms, event, booking);
}
