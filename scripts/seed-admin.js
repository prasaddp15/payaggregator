const bcrypt = require('bcryptjs')
const { sql, getPool } = require('../src/config/database')

const adminUser = {
  fullName: 'OneRoute Admin',
  email: 'admin@oneroute.com',
  password: 'Admin@456',
  role: 'SUPER_ADMIN',
}

async function run() {
  const pool = await getPool()
  const existing = await pool
    .request()
    .input('Email', sql.NVarChar(255), adminUser.email)
    .query('SELECT TOP 1 Id FROM dbo.Users WHERE Email = @Email')

  const passwordHash = await bcrypt.hash(adminUser.password, 12)

  if (existing.recordset[0]) {
    await pool
      .request()
      .input('Id', sql.BigInt, existing.recordset[0].Id)
      .input('FullName', sql.NVarChar(150), adminUser.fullName)
      .input('PasswordHash', sql.NVarChar(255), passwordHash)
      .input('Role', sql.NVarChar(40), adminUser.role)
      .query(`
        UPDATE dbo.Users
        SET FullName = @FullName,
            PasswordHash = @PasswordHash,
            Role = @Role,
            Status = 'Active',
            UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @Id;
      `)
    console.log(`Admin user updated: ${adminUser.email}`)
  } else {
    await pool
      .request()
      .input('FullName', sql.NVarChar(150), adminUser.fullName)
      .input('Email', sql.NVarChar(255), adminUser.email)
      .input('PasswordHash', sql.NVarChar(255), passwordHash)
      .input('Role', sql.NVarChar(40), adminUser.role)
      .query(`
        INSERT INTO dbo.Users (ClientId, FullName, Email, PasswordHash, Role, Status)
        VALUES (NULL, @FullName, @Email, @PasswordHash, @Role, 'Active');
      `)
    console.log(`Admin user created: ${adminUser.email}`)
  }

  await pool.close()
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
