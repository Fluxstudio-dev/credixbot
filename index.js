// index.js (cleaned & fixed)
// Requires: discord.js v14+, fs-extra
import { 
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder,
  EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder,
  PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle,
  InteractionType, ChannelType
} from "discord.js";
import fs from "fs-extra";

/* ===== CONFIG ===== */
const TOKEN = process.env.TOKEN ?? "MTQ0OTE0NTIzODYwOTQ2NTQ0OA.GhH2Nz.ZuT77-5X4r6sh9q05TtRa-0F_OPOt3-9yyxOMA";
const CLIENT_ID = "1449145238609465448";
const LOG_CHANNEL_ID = "1449229968524709990";
const WELCOME_CHANNEL_ID = "1449223975585714186";
const MENTION_CHANNELS = ["1449191104024150159", "1449228122724761780"];
const STAFF_ROLE_ID = [
  "1449232675335573626",
  "1449482689814990998",
  "1449480140470882396",
  "1449232543428907160",
  "1449234974241980426"
];
const RATING_LOG_CHANNEL = "1449512473978863911";

/* ===== CLIENT ===== */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

/* ===== DATABASE (simple JSON) ===== */
const dbPath = "./wallets.json";
if (!fs.existsSync(dbPath)) fs.writeJSONSync(dbPath, {});
const loadDB = () => fs.readJSONSync(dbPath);
const saveDB = (data) => fs.writeJSONSync(dbPath, data, { spaces: 2 });

function ensureWallet(userId) {
  const db = loadDB();
  if (!db[userId]) {
    db[userId] = { balance: 0 };
    saveDB(db);
  }
}

/* ===== commands ===== */
const commands = [
  new SlashCommandBuilder().setName("balance").setDescription("عرض رصيدك"),
  new SlashCommandBuilder()
    .setName("b")
    .setDescription("عرض رصيد شخص آخر")
    .addUserOption(o => o.setName("user").setDescription("اليوزر").setRequired(true)),
  new SlashCommandBuilder()
    .setName("transfer")
    .setDescription("تحويل كوينز")
    .addUserOption(o => o.setName("user").setDescription("المستلم").setRequired(true))
    .addIntegerOption(o => o.setName("amount").setDescription("المبلغ").setRequired(true)),
  new SlashCommandBuilder()
  .setName("ping")
  .setDescription("سرعة وحالة البوت 🏓")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder()
    .setName("dm-rate")
    .setDescription("إرسال DM تقييم للسيرفر")
    .addUserOption(o => o.setName("user").setDescription("العضو").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder()
    .setName("set-ticket")
    .setDescription("إنشاء رسالة تذاكر مخصصة")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName("description").setDescription("وصف رسالة التكت").setRequired(true))
    .addStringOption(o => o.setName("button").setDescription("اسم زر فتح التكت").setRequired(true))
].map(c => c.toJSON());

/* ===== deploy (global) =====
   If you want fast testing, switch to applicationGuildCommands(CLIENT_ID, GUILD_ID)
*/
const rest = new REST({ version: "10" }).setToken(TOKEN);
(async () => {
  try {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log("✅ Slash commands registered");
  } catch (err) {
    console.error("Failed to register commands:", err);
  }
})();

/* ===== simple log helper ===== */
async function sendLog(title, description) {
  const ch = await client.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
  if (!ch || !ch.isTextBased()) return;
  const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor("Blue").setTimestamp();
  ch.send({ embeds: [embed] }).catch(() => null);
}

/* ===== ready ===== */
client.on("ready", async () => {
  console.log(`🤖 Logged in as ${client.user.tag}`);
  // ensure wallets for existing members
  for (const guild of client.guilds.cache.values()) {
    await guild.members.fetch().catch(() => null);
    guild.members.cache.forEach(m => ensureWallet(m.id));
  }
});

/* ===== single interaction handler (commands / buttons / modals) ===== */
client.on("interactionCreate", async (interaction) => {
  // load DB fresh per interaction
  const db = loadDB();

  // ---------- Slash Commands ----------
  if (interaction.isChatInputCommand()) {
    const cmd = interaction.commandName;

    // /balance
    if (cmd === "balance") {
      ensureWallet(interaction.user.id);
      const balance = loadDB()[interaction.user.id].balance;
      return interaction.reply({ content: `💰 رصيدك: **${balance.toLocaleString()} Credix**` });
    }

    // /b
    if (cmd === "b") {
  const target = interaction.options.getUser("user");

  const member = await interaction.guild.members.fetch(target.id).catch(() => null);
  if (!member) {
    return interaction.reply({ content: "❌ العضو غير موجود.", ephemeral: true });
  }

  // 🔒 منع رؤية محفظة الإدارة
  if (STAFF_ROLE_ID.some(roleId => member.roles.cache.has(roleId))) {
  return interaction.reply({
    content: "🔒 ممنوع عرض محفظة الإدارة.",
    ephemeral: true
  });
}

  ensureWallet(target.id);
  const balance = loadDB()[target.id].balance;

  await interaction.reply({
    content: `💳 رصيد **${target.tag}**: **${balance.toLocaleString()} Credix**`
  });

  return sendLog(
    "Check Other User Balance",
    `${interaction.user.tag} حاول يشوف رصيد ${target.tag}`
  );
}


    // /transfer  (quick op — reply directly)
    if (cmd === "transfer") {
      const target = interaction.options.getUser("user");
      const amount = interaction.options.getInteger("amount");
      ensureWallet(interaction.user.id);
      ensureWallet(target.id);

      if (target.bot) return interaction.reply({ content: "❌ لا يمكن التحويل لبوت.", ephemeral: true });
      if (target.id === interaction.user.id) return interaction.reply({ content: "❌ لا يمكنك التحويل لنفسك.", ephemeral: true });
      if (amount <= 0) return interaction.reply({ content: "❌ المبلغ لازم يكون موجب.", ephemeral: true });
      if (db[interaction.user.id].balance < amount) return interaction.reply({ content: "❌ رصيدك غير كافي.", ephemeral: true });

      // perform transfer
      db[interaction.user.id].balance -= amount;
      db[target.id].balance += amount;
      saveDB(db);

      await interaction.reply({
        content: `✅ حولت **${amount.toLocaleString()} Credix** إلى <@${target.id}>\n💰 رصيدك الآن: **${db[interaction.user.id].balance.toLocaleString()} Credix**`
      });
      return sendLog("Transfer", `${interaction.user.tag} حول ${amount.toLocaleString()} Credix إلى ${target.tag}`);
    }

    // /ping (defer+edit as it's small)
    if (cmd === "ping") {
      await interaction.deferReply({ ephemeral: true });
      const latency = Date.now() - interaction.createdTimestamp;
      const wsPing = Math.round(client.ws.ping);
      await interaction.editReply(`🏓 Pong!\n⚡ Latency: **${latency}ms**\n📡 WS Ping: **${wsPing}ms**`);
      return sendLog("Ping", `${interaction.user.tag} استخدم /ping`);
    }

    // /dm-rate (admin) -> send DM with 1..10 buttons
    if (cmd === "dm-rate") {
      const target = interaction.options.getUser("user");
      try {
        // build 10 buttons into two rows (5 + 5)
        const buttons = [];
        for (let i = 1; i <= 10; i++) {
          buttons.push(new ButtonBuilder().setCustomId(`rate_${i}`).setLabel(String(i)).setStyle(ButtonStyle.Primary));
        }
        const rows = [
          new ActionRowBuilder().addComponents(...buttons.slice(0, 5)),
          new ActionRowBuilder().addComponents(...buttons.slice(5, 10))
        ];

        await target.send({
          content: "⭐ **قيم السيرفر من 10**\nرأيك يفرق معانا جدًا 🤍",
          components: rows
        });

        await interaction.reply({ content: `✅ تم إرسال التقييم إلى ${target.tag}`, ephemeral: true });
      } catch (err) {
        await interaction.reply({ content: "❌ لا يمكن إرسال DM (الخاص مغلق أو خطأ)", ephemeral: true });
      }
      return;
    }

    // /set-ticket (admin) -> post a public ticket message with a button
    if (cmd === "set-ticket") {
      const description = interaction.options.getString("description");
      const buttonLabel = interaction.options.getString("button");

      const embed = new EmbedBuilder().setTitle("🎫 نظام التذاكر").setDescription(description).setColor("Blue");
      const button = new ButtonBuilder().setCustomId("open_ticket").setLabel(buttonLabel).setStyle(ButtonStyle.Primary);
      const row = new ActionRowBuilder().addComponents(button);

      await interaction.reply({ embeds: [embed], components: [row] }); // visible to all
      sendLog("Ticket System Setup", `${interaction.user.tag} أنشأ رسالة تكت مخصصة`);
      return;
    }
  }

  // ---------- Modal submit ----------
  if (interaction.type === InteractionType.ModalSubmit) {
    // ticket modal logic if you used modal (not used here) — placeholder
    // (We are using simple button -> create ticket without modal in this file)
  }

  // ---------- Buttons (all) ----------
  if (interaction.isButton()) {
    const id = interaction.customId;

    // --- Rating buttons (likely pressed in DM) ---
    if (id.startsWith("rate_")) {
      // acknowledge quickly
      await interaction.deferUpdate().catch(() => null); // acknowledge button press

      const rating = id.split("_")[1];
      // send to rating log channel
      const ch = await client.channels.fetch(RATING_LOG_CHANNEL).catch(() => null);
      if (ch && ch.isTextBased()) {
        const embed = new EmbedBuilder()
          .setColor("Gold")
          .setTitle("📊 تقييم جديد")
          .addFields(
            { name: "👤 العضو", value: `<@${interaction.user.id}>`, inline: true },
            { name: "⭐ التقييم", value: `${rating}/10`, inline: true }
          )
          .setTimestamp();
        await ch.send({ embeds: [embed] }).catch(() => null);
      }

      // reply in DM channel (ack)
      try {
        // DM channel available as interaction.channel (if button pressed in DM)
        if (interaction.channel && interaction.channel.isDMBased && interaction.channel.isTextBased()) {
          await interaction.channel.send(`✅ شكرًا لتقييمك (${rating}/10) 🤍`).catch(() => null);
        } else {
          // fallback: DM user
          await interaction.user.send(`✅ شكرًا لتقييمك (${rating}/10) 🤍`).catch(() => null);
        }
      } catch {}
      return;
    }

    // --- Ticket open button (created by /set-ticket) ---
    if (id === "open_ticket") {
      // this can be slow (create channel) -> defer reply ephemeral and then edit
      await interaction.deferReply({ ephemeral: true });

      const guild = interaction.guild;
      if (!guild) return interaction.editReply({ content: "❌ هذا الزر يجب أن يستخدم داخل سيرفر." });

      // prevent duplicate ticket
      const existing = guild.channels.cache.find(c => c.name === `ticket-${interaction.user.id}`);
      if (existing) return interaction.editReply({ content: `❌ لديك تذكرة مفتوحة بالفعل: <#${existing.id}>` });

      // create channel under same guild (optionally set parent category)
      const ticketChannel = await guild.channels.create({
        name: `ticket-${interaction.user.id}`,
        type: ChannelType.GuildText,
        permissionOverwrites: [
          { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
          { id: STAFF_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }
        ]
      }).catch(err => null);

      if (!ticketChannel) return interaction.editReply({ content: "❌ فشل إنشاء التذكرة. تأكد من صلاحيات البوت." });

      // send initial message with admin buttons
      const lockBtn = new ButtonBuilder().setCustomId("lock_ticket").setLabel("🔒 قفل التكت").setStyle(ButtonStyle.Secondary);
      const deleteBtn = new ButtonBuilder().setCustomId("delete_ticket").setLabel("🗑️ حذف التكت").setStyle(ButtonStyle.Danger);
      const row = new ActionRowBuilder().addComponents(lockBtn, deleteBtn);

      await ticketChannel.send({ content: `<@${interaction.user.id}> مرحباً! الإدارة هنا لمساعدتك.`, components: [row] }).catch(() => null);

      await interaction.editReply({ content: `✅ تم إنشاء تذكرتك: <#${ticketChannel.id}>` });
      await sendLog("Ticket Created", `${interaction.user.tag} أنشأ تكت: ${ticketChannel.name}`);
      return;
    }

    // --- Ticket admin buttons ---
    if (id === "lock_ticket" || id === "delete_ticket") {
      // only staff role allowed
      const member = interaction.member;
      const hasStaff = member?.roles?.cache?.has?.(STAFF_ROLE_ID);
      if (!hasStaff) {
        // use deferUpdate to ack and then send ephemeral follow-up if needed
        await interaction.deferUpdate().catch(() => null);
        return interaction.followUp?.({ content: "❌ فقط الإدارة يمكنها استخدام هذا الزر.", ephemeral: true }).catch(() => null);
      }

      // perform action
      // lock: remove SEND_MESSAGES for ticket owner
      if (id === "lock_ticket") {
        await interaction.deferUpdate().catch(() => null);
        const ch = interaction.channel;
        if (!ch || ch.type !== ChannelType.GuildText) return;
        const parts = ch.name.split("-");
        const memberId = parts[1];
        await ch.permissionOverwrites.edit(memberId, { SendMessages: false }).catch(() => null);
        await ch.send("🔒 تم قفل التكت، العضو لا يمكنه الكتابة الآن.").catch(() => null);
        return sendLog("Ticket Locked", `${interaction.user.tag} قفل ${ch.name}`);
      }

      // delete
      if (id === "delete_ticket") {
        await interaction.deferUpdate().catch(() => null);
        const ch = interaction.channel;
        if (!ch || ch.type !== ChannelType.GuildText) return;
        const name = ch.name;
        await ch.send("🗑️ التكت سيتم حذفه خلال ثانيتين...").catch(() => null);
        setTimeout(() => ch.delete().catch(() => null), 2000);
        return sendLog("Ticket Deleted", `${interaction.user.tag} حذف ${name}`);
      }
    }
  } // end if isButton
}); // end interactionCreate

/* ===== MEMBER JOIN/LEAVE & other logs ===== */
client.on("guildMemberAdd", async (member) => {
  const logChannel = member.guild.channels.cache.get(LOG_CHANNEL_ID);
  if (logChannel) logChannel.send({
    embeds: [{
      title: "✅ عضو دخل السيرفر",
      description: `<@${member.id}> انضم!`,
      color: 0x00FF00,
      timestamp: new Date()
    }]
  }).catch(() => null);

  const welcomeChannel = await member.guild.channels.fetch(WELCOME_CHANNEL_ID).catch(() => null);
  if (!welcomeChannel?.isTextBased()) return;
  const mentionText = MENTION_CHANNELS.map(id => `<#${id}>`).join(" و ");
  const welcomeEmbed = new EmbedBuilder()
    .setColor("Green")
    .setTitle(`🎉 أهلاً وسهلاً!`)
    .setDescription(`مرحباً بك <@${member.id}> في السيرفر! 😎\nلا تنسى قراءة ${mentionText}`)
    .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
    .setTimestamp()
    .setFooter({ text: "نتمنى لك وقت ممتع!" });
  welcomeChannel.send({ embeds: [welcomeEmbed] }).catch(() => null);
});

client.on("guildMemberRemove", member => {
  const logChannel = member.guild.channels.cache.get(LOG_CHANNEL_ID);
  if (!logChannel) return;
  logChannel.send({
    embeds: [{
      title: "❌ عضو خرج من السيرفر",
      description: `<@${member.id}> خرج.`,
      color: 0xFF0000,
      timestamp: new Date()
    }]
  }).catch(() => null);
});

client.on("messageDelete", message => {
  if (!message.guild) return;
  sendLog("Message Deleted", `🗑️ رسالة من ${message.author?.tag || "Unknown"} تم حذفها\n\`\`\`${message.content || "لا يوجد محتوى"}\`\`\``);
});

client.on("messageUpdate", (oldMsg, newMsg) => {
  if (!oldMsg.guild) return;
  sendLog("Message Edited", `✏️ رسالة من ${oldMsg.author?.tag || "Unknown"} تم تعديلها\n**قبل:**\n\`\`\`${oldMsg.content || ""}\`\`\`\n**بعد:**\n\`\`\`${newMsg.content || ""}\`\`\``);
});

client.on("channelCreate", channel => {
  if (!channel.guild) return;
  sendLog("Channel Created", `📁 تم إنشاء روم/كاتيجوري: **${channel.name}** (ID: ${channel.id})`);
});

client.on("channelDelete", channel => {
  if (!channel.guild) return;
  sendLog("Channel Deleted", `❌ تم حذف روم/كاتيجوري: **${channel.name}** (ID: ${channel.id})`);
});

/* ===== LOGIN ===== */
client.login(TOKEN);
