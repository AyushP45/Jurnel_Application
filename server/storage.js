import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const dataDir = path.join(__dirname, 'data')
const dataFile = path.join(dataDir, 'app-data.json')

const defaultData = {
  users: [],
  payments: [],
}

async function ensureDataFile() {
  await mkdir(dataDir, { recursive: true })

  try {
    await readFile(dataFile, 'utf8')
  } catch {
    await writeFile(dataFile, JSON.stringify(defaultData, null, 2))
  }
}

export async function readData() {
  await ensureDataFile()
  const raw = await readFile(dataFile, 'utf8')

  try {
    return JSON.parse(raw)
  } catch {
    await writeFile(dataFile, JSON.stringify(defaultData, null, 2))
    return structuredClone(defaultData)
  }
}

export async function writeData(data) {
  await ensureDataFile()
  await writeFile(dataFile, JSON.stringify(data, null, 2))
}
