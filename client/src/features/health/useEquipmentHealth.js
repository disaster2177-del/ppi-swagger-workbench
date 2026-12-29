import { useEffect, useMemo, useState } from 'react';
import { subscribeHealth } from '../ppi/lib/api.js';

const EMPTY = { equipment: new Map(), errors: [] };

/** Live equipment health: the status of every equipment joined with its details. */
export default function useEquipmentHealth() {
  const [state, setState] = useState(EMPTY);
  const [connection, setConnection] = useState('connecting');

  useEffect(
    () =>
      subscribeHealth({
        onSnapshot: ({ equipment, errors }) => setState({ equipment: new Map(equipment.map((e) => [e.id, e])), errors }),
        onBatch: ({ upserts, deletes, errors }) =>
          setState((prev) => {
            const equipment = new Map(prev.equipment);
            deletes.forEach((id) => equipment.delete(id));
            upserts.forEach((e) => equipment.set(e.id, e)); // keeps the position of known equipment
            return { equipment, errors };
          }),
        onConnection: setConnection,
      }),
    [],
  );

  const list = useMemo(() => [...state.equipment.values()], [state.equipment]);
  return { list, byId: state.equipment, errors: state.errors, connection };
}
