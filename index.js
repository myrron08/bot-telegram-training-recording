require('dotenv').config();
const fs = require('fs');
const TelegramBot = require('node-telegram-bot-api');
const token = process.env.BOT_TOKEN;
const bot = new TelegramBot(token, { polling: true });
const bookings = loadBookings();
const userState = {};  
bot.setMyCommands([
    { command: '/start', description: 'Начать работу' },
    { command: '/mybookings', description: 'Мои записи' },
    { command: '/cancel', description: 'Отменить запись' }

]);

// Я создаю бота, используя токен из переменных окружения. Включаю режим polling для получения обновлений от Telegram.

function loadBookings() {
    try {
        if (!fs.existsSync('bookings.json')) return {};
        const data = fs.readFileSync('bookings.json');
        return data.length ? JSON.parse(data) : {};
    } catch (e) {
        console.error('Ошибка чтения bookings.json:', e);
        return {};
    }
}

function  saveBookings(data) { 
    fs.writeFileSync('bookings.json', JSON.stringify(data, null, 2));
}



bot.on ('message', (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;
    
   if (text === '/cancel') { 
    const userBookings = [];
    
    for (const date in bookings) {
        for (const time in bookings[date]) {
            if (bookings[date][time]?.chatId === chatId) {
                userBookings.push({date, time});
            }
        }
    }
    if (userBookings.length === 0) {
        return bot.sendMessage(chatId, 'У вас нет активных бронирований для отмены.');
    }
    const keyboard = {
        reply_markup: {
            inline_keyboard: userBookings.map(b => [{
                text: `  📅 ${b.date} ⏰ ${b.time}`,
                callback_data: `cancel_${b.date}_${b.time}`
            }])
        }    
    };
    return bot.sendMessage(chatId, 'Выберите бронирование для отмены:', keyboard);
    }


    if (userState[chatId] && text && text !== '/start') {
        const {date, time} = userState[chatId];
        if (!bookings[date]) {
            bookings[date] = {};
        }
        bookings[date][time] = {
            name: text,
            chatId: chatId
        } 
         saveBookings(bookings);   
        // Я сохраняю бронирование в объекте bookings, используя дату и время в качестве ключей. Внутри я сохраняю имя пользователя и его chatId для подтверждения бронирования.
        delete userState[chatId];

        return bot.sendMessage (
            chatId,
            `Спасибо, ${text}! Ваша тренировка забронирована на ${date} в ${time}.`
        )
    }

    if (text === '/mybookings') {
        let result = '';
        for (const date in bookings) {
            for (const time in bookings[date]) {
                if (bookings[date][time]?.chatId === chatId) {
                    result += `📅 ${date} ⏰ ${time} 👤 ${bookings[date][time].name}\n`; }
                }
            }
            if (!result) {
                return bot.sendMessage(chatId, 'У вас нет бронирований.');
            }
            return bot.sendMessage(chatId, `Ваши бронирования:\n${result}`);
    }

  if (text === '/start') {
    const days = getNextDays(7);
    const keyboard = days.map(day => [{text: day, callback_data: `data_${day}` }]) 
    bot.sendMessage(chatId, 'Привет! Я бот для бронирования тренировок. Выберите дату, чтобы увидеть доступные слоты.', {
        reply_markup: { inline_keyboard: keyboard }
    
    });
  }
});

// Я обрабатываю входящие сообщения от пользователей. Если пользователь отправляет команду /start, я генерирую список следующих 7 дней и создаю inline клавиатуру с этими датами. Каждая кнопка содержит callback_data, которая указывает на выбранную дату.
// Если пользователь уже выбрал дату и время (сохраненные в userState), я сохраняю его имя в объекте bookings и отправляю подтверждение бронирования.



            bot.on('callback_query',(query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    bot.answerCallbackQuery(query.id);
            
    if (data.startsWith('cancel_')) {
    const [_, date, time] = data.split('_');

    if (
        bookings[date] &&
        bookings[date][time] &&
        bookings[date][time].chatId === chatId
    ) {
        delete bookings[date][time];

        if (Object.keys(bookings[date]).length === 0) {
            delete bookings[date];
        }

        saveBookings(bookings);

        return bot.sendMessage(
            chatId,
            `❌ Запись на ${date} ${time} отменена`
        );
    }

    return bot.sendMessage(chatId, 'Ошибка отмены');
}
            

    // ДАТА
    if (data.startsWith('data_')){
        const date = data.replace('data_', "");
        const slots = buildSlotsForDay(date);

        const keyboard = {
            reply_markup: {
                inline_keyboard: slots.map(s => { 
                    const isBooked = bookings[date]?.[s.time];

              return [{
                text: isBooked ? `${s.time} (Забронировано)` : s.time,
                callback_data: isBooked ? 'busy' : `time_${s.time}_${date}`,
                // Если слот уже забронирован, я добавляю пометку "(Забронировано)" к тексту кнопки и делаю ее неактивной.
              }]
            })
            }
        };

        return bot.sendMessage(
            chatId,
            `Доступные слоты для ${date}:`,
            keyboard
        );
    }

    if (data === 'busy') {
        return bot.sendMessage(chatId, 'Этот слот уже забронирован. Пожалуйста, выберите другой.');
    };
    //  ВРЕМЯ
    if (data.startsWith('time_')){
      const [_, time, date] = data.split('_');
      userState[chatId] = {time, date}; // Сохраняю выбранное время и дату в userState, чтобы использовать их при вводе имени.


        return bot.sendMessage(
            chatId,
            `Вы выбрали время ${time}. Пожалуйста, введите ваше имя для бронирования.`
        );
    }
});

//Я обрабатываю callback_query от Telegram. 
// В зависимости от callback_data определяю, нажата дата или время.
// Если дата — генерирую доступные слоты и динамически создаю inline клавиатуру через map.
// Если время — извлекаю его и перевожу пользователя на следующий шаг (ввод имени).

  


function  getNextDays(count) {
    const result = [];
    const today = new Date ();  
    for (let i = 0 ; i < count; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() + i);
        const yyy = d.getFullYear();
        const mmm = String(d.getMonth() + 1).padStart(2, '0');
        const ddd = String(d.getDate()).padStart(2, '0');
        result.push(`${yyy}-${mmm}-${ddd}`);
    }
    return result;
    };

    // Эта функция генерирует массив строк с датами в формате YYYY-MM-DD, начиная с сегодняшнего дня и продолжая на заданное количество дней вперед.

function buildSlotsForDay(dateStr) {
    const slots = [];
    for (let hour = 9; hour < 19; hour++) {
        const hh = String(hour).padStart(2, '0');
        slots.push({time: `${hh}:00`, bookedBy: null});
    }
    
    return slots;
}

// Эта функция создает массив слотов для конкретного дня
