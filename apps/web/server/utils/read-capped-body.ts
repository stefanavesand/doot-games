/**
 * Read the request body into memory but never keep more than `max` bytes: once the
 * running total exceeds the cap we stop accumulating and drain the rest to nowhere,
 * so an unbounded chunked upload (no Content-Length) can't exhaust memory. Reads the
 * Node request stream directly to avoid the web-stream reader's cancel/close pitfalls.
 */
export function readCappedBody(
  event: { node: { req: NodeJS.ReadableStream } },
  max: number,
): Promise<Uint8Array> {
  const req = event.node.req
  return new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    let over = false
    let settled = false
    const finish = (err: unknown, buf?: Uint8Array) => {
      if (settled) return
      settled = true
      req.removeListener('data', onData)
      req.removeListener('end', onEnd)
      req.removeListener('error', onErr)
      if (err) reject(err)
      else resolve(buf as Uint8Array)
    }
    const onData = (chunk: Buffer) => {
      if (over) return // past the cap: keep draining but hold no more memory
      total += chunk.length
      if (total > max) {
        over = true
        return
      }
      chunks.push(chunk)
    }
    const onEnd = () => {
      if (over) finish(createError({ statusCode: 413, statusMessage: 'Upload is too large.' }))
      else finish(null, new Uint8Array(Buffer.concat(chunks)))
    }
    const onErr = (e: Error) => finish(e)
    req.on('data', onData)
    req.on('end', onEnd)
    req.on('error', onErr)
  })
}
