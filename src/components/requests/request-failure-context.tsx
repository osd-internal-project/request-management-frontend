"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { FieldProblem } from "./field-errors";

/**
 * Where a refused move is corrected on the detail page. The button that was
 * pressed sits at the top; the fields it is about are in another card.
 */
export type FailurePlace = "request" | "documents" | "step";

/** Marks the problems that are its own and answers with their keys. */
type Sink = (problems: readonly FieldProblem[]) => readonly string[];

const Places = createContext<Map<FailurePlace, Sink> | null>(null);

export function RequestFailureProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [places] = useState(() => new Map<FailurePlace, Sink>());
  return <Places value={places}>{children}</Places>;
}

/** Offers this card as the place to correct what belongs to it; null = it is not one. */
export function useFailurePlace(place: FailurePlace | null, sink: Sink) {
  const places = useContext(Places);
  const latest = useRef(sink);
  useEffect(() => {
    latest.current = sink;
  });
  useEffect(() => {
    if (!place) return;
    places?.set(place, (problems) => latest.current(problems));
    return () => {
      places?.delete(place);
    };
  }, [places, place]);
}

/** Hands problems to the cards that can correct them; the keys somebody took. */
export function useReportFailure() {
  const places = useContext(Places);
  return (
    problems: readonly FieldProblem[],
    to: readonly FailurePlace[],
  ): readonly string[] =>
    problems.length
      ? to.flatMap((place) => places?.get(place)?.(problems) ?? [])
      : [];
}
