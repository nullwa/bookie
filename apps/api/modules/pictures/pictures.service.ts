import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectDataSource } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'

import type { PictureType, UploadedPicture } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { UPLOADS_PATH } from '@/config/uploads.config'

/**
 * The files of the uploaded pictures, in `API_UPLOADS_DIR`.
 * Accounts and businesses keep the address of theirs. Each file has a random name of its own and never changes: another
 * picture is another file.
 */
@Injectable()
export class PicturesService {
  /**
   * Logs the files that couldn't be deleted.
   */
  private readonly _logger = new Logger(PicturesService.name)

  /**
   * Gets what the service needs from Nest.
   *
   * @param _dataSource The database, to find which pictures are shown.
   * @param _configService The configuration, for `API_UPLOADS_DIR` and `API_URL`.
   */
  constructor(
    @InjectDataSource() private readonly _dataSource: DataSource,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  //#region Pictures

  /**
   * Keeps an uploaded picture.
   *
   * @param picture The picture, or `undefined` if the form had none.
   * @returns Its address, for anyone.
   * @throws ApiException `PICTURE_INVALID` (400) if there is none, or it isn't one of `PICTURE_TYPES`.
   */
  async save(picture: UploadedPicture | undefined): Promise<string> {
    const type = picture && typeOf(picture.buffer)
    if (!type) throw new ApiException('PICTURE_INVALID')
    const name = `${randomUUID()}.${type}`
    await mkdir(this._directory(), { recursive: true })
    await writeFile(join(this._directory(), name), picture.buffer)
    return `${this._configService.get('API_URL', { infer: true })}${UPLOADS_PATH}/${name}`
  }

  /**
   * Deletes the file of a picture just replaced or removed, unless something else shows it.
   * It never throws: a failure is logged, and {@link PicturesService#deleteUnused} tries again.
   *
   * @param url Its address, `null` if there was none. One that isn't an uploaded picture's is ignored.
   */
  async discard(url: string | null): Promise<void> {
    const name = nameOf(url)
    if (!name) return
    try {
      if (!(await this._usedNames()).has(name)) await rm(join(this._directory(), name), { force: true })
    } catch (error) {
      this._logger.error(`Couldn't delete the picture ${name}`, error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Deletes the pictures nothing shows, uploaded more than a day ago: one just uploaded may not be saved yet.
   * Any other file in the folder is left alone.
   *
   * @returns How many were deleted.
   */
  async deleteUnused(): Promise<number> {
    await mkdir(this._directory(), { recursive: true })
    const used = await this._usedNames()
    let deleted = 0
    for (const name of await readdir(this._directory())) {
      const path = join(this._directory(), name)
      if (!FILE_NAME.test(name) || used.has(name) || (await stat(path)).mtimeMs > Date.now() - DAY) continue
      await rm(path, { force: true })
      deleted++
    }
    return deleted
  }

  //#endregion

  //#region Helpers

  /**
   * The folder of the pictures.
   *
   * @returns Its absolute path.
   */
  private _directory(): string {
    return resolve(this._configService.get('API_UPLOADS_DIR', { infer: true }))
  }

  /**
   * The files something shows: a profile, a logo or a photo.
   * By name, so they are still found once `API_URL` changes.
   *
   * @returns Their names.
   */
  private async _usedNames(): Promise<Set<string>> {
    const rows = await this._dataSource.query<{ url: string }[]>(
      `SELECT avatar_url AS url FROM users WHERE avatar_url IS NOT NULL
      UNION ALL SELECT logo_url FROM businesses WHERE logo_url IS NOT NULL
      UNION ALL SELECT url FROM business_photos`
    )
    return new Set(rows.map(({ url }) => nameOf(url)).filter((name) => name !== null))
  }

  //#endregion
}

//#region Helpers

/**
 * A day, in milliseconds.
 */
const DAY = 24 * 60 * 60 * 1000

/**
 * The name of an uploaded picture's file. No other file is ever deleted.
 */
const FILE_NAME = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}\.(jpg|png|webp)$/

/**
 * The file an address leads to.
 *
 * @param url The address, if any.
 * @returns The name of the file, or `null` if it isn't an uploaded picture's address.
 */
function nameOf(url: string | null): string | null {
  const [path, name] = [url?.slice(0, url.lastIndexOf('/')), url?.slice(url.lastIndexOf('/') + 1)]
  return path?.endsWith(UPLOADS_PATH) && name && FILE_NAME.test(name) ? name : null
}

/**
 * What a file really is, from its first bytes: its name and declared type prove nothing.
 *
 * @param bytes The file.
 * @returns Its type, or `null` if it isn't one of `PICTURE_TYPES`.
 */
function typeOf(bytes: Uint8Array): PictureType | null {
  const start = Buffer.from(bytes.subarray(0, 12)).toString('latin1')
  if (start.startsWith('\xff\xd8\xff')) return 'jpg'
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if (start.startsWith('RIFF') && start.endsWith('WEBP')) return 'webp'
  return null
}

//#endregion
