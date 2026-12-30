import { z } from 'zod';

type WithoutDefault<T> = T extends z.ZodDefault<infer I> ? I
  : T extends z.ZodPipe<z.ZodDefault<infer I>, infer O> ? z.ZodPipe<I, O>
  : T;
type PatchShape<S extends z.ZodRawShape> = { [K in keyof S]: z.ZodOptional<WithoutDefault<S[K]> extends z.core.SomeType ? WithoutDefault<S[K]> : never> };

function withoutDefault(field: z.core.$ZodType): z.core.$ZodType {
  if (field instanceof z.ZodDefault) return withoutDefault(field.def.innerType);
  if (field instanceof z.ZodPipe) {
    const input = withoutDefault(field.def.in);
    return input === field.def.in ? field : z.pipe(input, field.def.out as z.core.$ZodType<unknown, unknown>);
  }
  return field;
}

/** Schéma de modification : tous les champs deviennent facultatifs, et un champ
 *  absent reste absent. Ne pas utiliser `.partial()` : depuis zod 4, il remplit
 *  les champs absents avec leur valeur par défaut, et renommer un compte
 *  remettrait son solde initial à 0. */
export function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>): z.ZodObject<PatchShape<S>> {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => {
      return [key, z.optional(withoutDefault(field))];
    }),
  );
  return z.object(shape) as unknown as z.ZodObject<PatchShape<S>>;
}
