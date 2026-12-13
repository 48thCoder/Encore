import { MongoClient } from 'mongodb'

export const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/?replicaSet=encore'

export async function openDatabase(name = process.env.DB_NAME || 'encore') {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  try {
    await client.connect()
    const db = client.db(name)
    await db.collection('events').createIndex({ eventCode: 1 }, { unique: true })
    await db.collection('events').createIndex({ startsAt: 1 })
    await db.collection('bookings').createIndex({ userId: 1, bookedAt: -1 })
    await db.collection('users').createIndex({ email: 1 }, { unique: true })
    await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    return db
  } catch (error) {
    await client.close()
    throw error
  }
}
