export type ApiFailure = { kind: 'api'; code: string; message?: string } | { kind: 'network' }

export const messageForError: (failure: ApiFailure) => string = () => undefined as unknown as string
