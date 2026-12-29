import { readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import { DataSource } from 'typeorm'

import { BUSINESS_MAX_PHOTOS, PICTURE_MAX_SIZE, USERS_PER_PAGE, businessPhotoSchema, businessSchema, userPageSchema, userSchema } from '@bookie/kit'
import type { Business, BusinessPhoto, User, UserPage, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { setupUploads } from '@/config/uploads.config'
import { PicturesTasks } from '@/modules/pictures/pictures.task'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * The start of a picture of each type: all the API looks at.
 */
const PICTURES = {
  jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]),
  webp: Buffer.from('RIFF1234WEBPVP8 '),
}

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

describe('Pictures and accounts (e2e)', () => {
  let app: NestExpressApplication
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getStorageToken())
      .useValue(unlimited)
      .compile()
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false })
    setupUploads(app)
    await app.init()
    db = app.get(DataSource)
  })

  beforeEach(async () => {
    await db.query('truncate table users, login_attempts cascade')
  })

  afterAll(async () => {
    await app.close()
  })

  //#region Helpers

  /**
   * Creates a verified account and signs it in.
   *
   * @param role The account's role.
   * @param email Its address.
   * @returns `send`, which sends a request as them, and `upload`, which sends a picture.
   */
  const signedInAs = async (role: UserRole, email = `${role}@example.com`) => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    const { body } = await request(app.getHttpServer()).post('/auth/login').send({ email, password: PASSWORD }).expect(200)
    const bearer = `Bearer ${body.data.accessToken}`
    const send = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, data?: object) => request(app.getHttpServer())[method](path).set('Authorization', bearer).send(data)
    const upload = (method: 'post' | 'put', path: string, picture: Buffer = PICTURES.jpg, field = 'picture') => request(app.getHttpServer())[method](path).set('Authorization', bearer).attach(field, picture, 'me.jpg')
    return { id, send, upload }
  }

  /**
   * The uploaded files.
   *
   * @returns Their names, sorted.
   */
  const files = () => readdirSync(process.env.API_UPLOADS_DIR!).sort()

  /**
   * The file of a picture.
   *
   * @param url Its address.
   * @returns The name of the file.
   */
  const nameOf = (url: string | null) => url!.split('/').at(-1)!

  //#endregion

  it('changes the picture of a profile, serves it to anyone, and deletes the previous one', async () => {
    const { send, upload } = await signedInAs('client')
    const before = files().length
    let user!: User
    for (const [type, picture] of Object.entries(PICTURES)) {
      user = (await upload('put', '/users/me/avatar', picture).expect(200)).body.data
      expect(userSchema.strict().safeParse(user).success).toBe(true)
      expect(user.avatarUrl).toMatch(new RegExp(`/uploads/[\\da-f-]{36}\\.${type}$`))
      expect(files()).toHaveLength(before + 1)
    }
    const served = await request(app.getHttpServer()).get(new URL(user.avatarUrl!).pathname).expect(200)
    expect(served.headers).toMatchObject({ 'content-type': 'image/webp', 'cross-origin-resource-policy': 'cross-origin' })
    await request(app.getHttpServer()).get('/uploads/').expect(404)
    await request(app.getHttpServer()).get('/uploads/..%2fpackage.json').expect((response) => expect(response.status).not.toBe(200))

    expect((await send('patch', '/users/me', { avatarUrl: null }).expect(200)).body.data.avatarUrl).toBeNull()
    expect(files()).toHaveLength(before)
  })

  it('refuses anything but a picture that is light enough', async () => {
    const { send, upload } = await signedInAs('client')
    const before = files()
    const large = Buffer.concat([PICTURES.jpg, Buffer.alloc(PICTURE_MAX_SIZE)])
    for (const refused of [upload('put', '/users/me/avatar', Buffer.from('<svg onload="alert(1)"/>')), upload('put', '/users/me/avatar', Buffer.alloc(0)), upload('put', '/users/me/avatar', large), upload('put', '/users/me/avatar', PICTURES.jpg, 'file'), send('put', '/users/me/avatar', { picture: 'x' })]) {
      expect((await refused.expect(400)).body.error.code).toBe('PICTURE_INVALID')
    }
    await request(app.getHttpServer()).put('/users/me/avatar').attach('picture', PICTURES.jpg, 'me.jpg').expect(401)
    expect(files()).toEqual(before)
  })

  it("never deletes a picture someone else has, even with its address", async () => {
    const [ada, eve] = [await signedInAs('client', 'ada@example.com'), await signedInAs('client', 'eve@example.com')]
    const { avatarUrl } = (await ada.upload('put', '/users/me/avatar').expect(200)).body.data
    await eve.send('patch', '/users/me', { avatarUrl }).expect(200)
    await eve.send('patch', '/users/me', { avatarUrl: null }).expect(200)
    expect(files()).toContain(nameOf(avatarUrl))
  })

  it("changes a business's logo and photos, for its owner only", async () => {
    const { send, upload } = await signedInAs('owner')
    const { id, slug } = (await send('post', '/businesses', { name: 'Salon' }).expect(201)).body.data as Business
    const path = `/businesses/mine/${id}`
    const logo = (await upload('put', `${path}/logo`, PICTURES.png).expect(200)).body.data as Business
    expect(businessSchema.strict().safeParse(logo).success).toBe(true)

    let photos: BusinessPhoto[] = []
    for (let count = 0; count < 3; count++) photos = (await upload('post', `${path}/photos`).expect(201)).body.data
    expect(businessPhotoSchema.strict().array().safeParse(photos).success).toBe(true)
    const [first, second, third] = photos.map((photo) => photo.id) as [number, number, number]
    const ordered = (await send('put', `${path}/photos`, { photoIds: [third, first, second] }).expect(200)).body.data as BusinessPhoto[]
    expect(ordered.map((photo) => photo.id)).toEqual([third, first, second])
    for (const photoIds of [[first, second], [first, second, second], [first, second, 2_000_000_000]]) await send('put', `${path}/photos`, { photoIds }).expect(400)

    expect((await send('get', path).expect(200)).body.data).toMatchObject({ logoUrl: logo.logoUrl, photos: ordered })
    expect((await request(app.getHttpServer()).get(`/businesses/${slug}`).expect(200)).body.data).toMatchObject({ logoUrl: logo.logoUrl, photos: ordered })

    const left = (await send('delete', `${path}/photos/${first}`).expect(200)).body.data as BusinessPhoto[]
    expect(left.map((photo) => photo.id)).toEqual([third, second])
    expect(files()).not.toContain(nameOf(photos[0]!.url))
    await send('delete', `${path}/photos/${first}`).expect(404)
    for (let time = 0; time < 2; time++) expect((await send('delete', `${path}/logo`).expect(200)).body.data.logoUrl).toBeNull()
    expect(files()).not.toContain(nameOf(logo.logoUrl))

    const eve = await signedInAs('owner', 'eve@example.com')
    const before = files()
    await eve.upload('put', `${path}/logo`).expect(404)
    await eve.upload('post', `${path}/photos`).expect(404)
    await eve.send('delete', `${path}/photos/${second}`).expect(404)
    await (await signedInAs('client')).upload('put', `${path}/logo`).expect(403)
    expect(files()).toEqual(before)
  })

  it('keeps 10 photos at most, even sent at once', async () => {
    const { send, upload } = await signedInAs('owner')
    const { id } = (await send('post', '/businesses', { name: 'Salon' }).expect(201)).body.data
    const answers = await Promise.all(Array.from({ length: BUSINESS_MAX_PHOTOS + 2 }, () => upload('post', `/businesses/mine/${id}/photos`)))
    expect(answers.filter(({ status }) => status === 201)).toHaveLength(BUSINESS_MAX_PHOTOS)
    expect(answers.filter(({ body }) => body.error?.code === 'PHOTO_LIMIT_REACHED')).toHaveLength(2)
  })

  it('deletes every night the pictures nothing shows, but no other file, nor a new one', async () => {
    const { send, upload } = await signedInAs('client')
    const directory = process.env.API_UPLOADS_DIR!
    const lose = async () => nameOf((await upload('put', '/users/me/avatar').expect(200)).body.data.avatarUrl)
    const age = (name: string) => utimesSync(join(directory, name), new Date(), new Date(Date.now() - 25 * 3_600_000))
    const [old, recent] = [await lose(), 'ffffffff-ffff-4fff-8fff-ffffffffffff.jpg']
    writeFileSync(join(directory, recent), PICTURES.jpg)
    writeFileSync(join(directory, 'notes.jpg'), 'mine')
    age(old)
    age('notes.jpg')
    await app.get(PicturesTasks).deleteUnused()
    expect(files()).toContain(old)

    await send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
    await app.get(PicturesTasks).deleteUnused()
    expect(files()).not.toContain(old)
    expect(files()).toEqual(expect.arrayContaining([recent, 'notes.jpg']))
  })

  it('lists the accounts to admins, with their businesses', async () => {
    const admin = await signedInAs('admin')
    const owner = await signedInAs('owner')
    const business = (await owner.send('post', '/businesses', { name: 'Salon Yasmine' }).expect(201)).body.data as Business
    await owner.send('post', '/staff', { businessId: business.id, username: 'grace', password: PASSWORD, firstName: 'Grace', lastName: 'Hopper' }).expect(201)
    await db.query("insert into users (first_name, last_name) values ('Walk', 'In')")
    const list = async (query = '') => (await admin.send('get', `/users${query}`).expect(200)).body.data as UserPage

    const all = await list()
    expect(userPageSchema.strict().safeParse(all).success).toBe(true)
    expect(all).toMatchObject({ page: 1, perPage: USERS_PER_PAGE, total: 3 })
    const salon = [{ id: business.id, name: business.name, slug: business.slug }]
    expect(all.users.map(({ role, businesses }) => [role, businesses])).toEqual([['staff', salon], ['owner', salon], ['admin', []]])
    expect((await list('?search=yasmine&role=owner')).users.map(({ id }) => id)).toEqual([owner.id])
    expect((await list('?search=grace%20hop')).total).toBe(1)
    expect(await list('?page=2')).toMatchObject({ users: [], total: 3 })
    await admin.send('get', '/users?role=boss').expect(400)
    await owner.send('get', '/users').expect(403)
  })
})
