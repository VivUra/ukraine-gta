import admin from 'firebase-admin'

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}')
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  })
}

const db = admin.firestore()

export default async function handler(req, res) {
  // Monobank надсилає GET-запит при первинній перевірці реєстрації Webhook
  if (req.method === 'GET') {
    return res.status(200).json({ status: 'ok', service: 'Chess.ua Monobank Webhook' })
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const body = req.body || {}

    if (body.type !== 'StatementItem' || !body.data?.statementItem) {
      return res.status(200).json({ ignored: true })
    }

    const { account, statementItem } = body.data

    // Якщо вказано MONOBANK_JAR_ACCOUNT_ID — приймаємо поповнення лише на цю Банку
    const targetJarAccount = process.env.MONOBANK_JAR_ACCOUNT_ID
    if (targetJarAccount && account !== targetJarAccount) {
      return res.status(200).json({ ignored: 'Other account' })
    }

    // Вхідний платіж має додатну суму (Monobank передає суму в копійках)
    const amountKopecks = Number(statementItem.amount || 0)
    if (amountKopecks <= 0) {
      return res.status(200).json({ ignored: 'Outgoing or zero transaction' })
    }

    // Курс: 1 грн = 1 Карбованець (50 грн = 50 карб., 100 грн = 100 карб.)
    const karbovantsiEarned = Math.floor(amountKopecks / 100)
    if (karbovantsiEarned < 1) {
      return res.status(200).json({ ignored: 'Less than 1 UAH' })
    }

    const txId = String(statementItem.id || '')
    if (!txId) {
      return res.status(400).json({ error: 'Missing transaction id' })
    }

    // Захист від дублювання одного й того ж платежу
    const donationRef = db.collection('chess_donations').doc(txId)
    const existingDonation = await donationRef.get()
    if (existingDonation.exists) {
      return res.status(200).json({ status: 'already_processed' })
    }

    // Дістаємо нікнейм гравця з коментаря: [Chess.ua: Нікнейм]
    const comment = String(statementItem.comment || statementItem.description || '')
    const match = comment.match(/\[Chess\.ua:\s*([^\]]+)\]/i)
    const rawNickname = match ? match[1].trim() : ''

    let creditedUserId = null
    let creditedNickname = null

    if (rawNickname) {
      const userSnap = await db
        .collection('chess_users')
        .where('nicknameLower', '==', rawNickname.toLowerCase())
        .limit(1)
        .get()

      if (!userSnap.empty) {
        const userDoc = userSnap.docs[0]
        creditedUserId = userDoc.id
        creditedNickname = userDoc.data().nickname

        await userDoc.ref.update({
          karbovantsi: admin.firestore.FieldValue.increment(karbovantsiEarned)
        })
      }
    }

    // Зберігаємо запис про донат в історію
    await donationRef.set({
      txId,
      accountId: account || '',
      amountUAH: amountKopecks / 100,
      karbovantsi: karbovantsiEarned,
      comment,
      parsedNickname: rawNickname,
      creditedUserId,
      creditedNickname,
      status: creditedUserId ? 'credited' : 'unmatched_nickname',
      createdAt: Date.now()
    })

    return res.status(200).json({
      status: 'ok',
      creditedNickname,
      karbovantsiEarned
    })
  } catch (err) {
    console.error('Monobank webhook error:', err)
    return res.status(500).json({ error: err.message || 'Internal Server Error' })
  }
}