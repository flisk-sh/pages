export function freeSlots(booked) {
  const free = [];
  for (let hour = 9; hour < 17; hour++) {
    const slot = String(hour).padStart(2, '0') + ':00';
    if (!booked.includes(slot)) free.push(slot);
  }
  return free;
}
