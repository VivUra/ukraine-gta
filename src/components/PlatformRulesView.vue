<template>
    <section class="rules-page">
      <div class="rules-container">
        <!-- Шапка сторінки -->
        <div class="rules-hero">
          <div class="rules-hero-badge">⚖️ Офіційний регламент спільноти</div>
          <h1>Правила платформи Chess.ua</h1>
          <p>
            Зведення норм чесної гри, поведінки на форумі, керування клубами та регламенту роботи адміністрації.
            Дотримання правил забезпечує комфортну та справедливу гру для кожного шахіста.
          </p>
  
          <!-- Швидка навігація по розділах -->
          <div class="rules-toc">
            <button
              v-for="sec in rulesSections"
              :key="sec.id"
              type="button"
              class="toc-chip"
              :class="{ active: activeSectionId === sec.id }"
              @click="scrollToRuleSection(sec.id)"
            >
              <span>{{ sec.icon }}</span>
              <span>{{ sec.shortTitle }}</span>
            </button>
          </div>
        </div>
  
        <!-- Пошук по правилах -->
        <div class="rules-search-bar">
          <span class="search-ico">🔍</span>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Пошук по пунктах правил (наприклад: чити, Elo, нікнейм, оффтоп, клуб, бан)..."
          />
          <button
            v-if="searchQuery"
            type="button"
            class="clear-search-btn"
            @click="searchQuery = ''"
          >
            ✕
          </button>
        </div>
  
        <!-- Розділи правил -->
        <div v-if="filteredSections.length === 0" class="rules-empty">
          За запитом «{{ searchQuery }}» пунктів правил не знайдено.
        </div>
  
        <div v-else class="rules-sections-list">
          <article
            v-for="section in filteredSections"
            :id="section.id"
            :key="section.id"
            class="rule-section-card"
          >
            <div class="section-header">
              <span class="section-icon">{{ section.icon }}</span>
              <div>
                <h2>{{ section.title }}</h2>
                <p v-if="section.subtitle">{{ section.subtitle }}</p>
              </div>
            </div>
  
            <div class="rule-items-list">
              <div
                v-for="item in section.items"
                :key="item.code"
                class="rule-item-row"
              >
                <div class="rule-code-badge">{{ item.code }}</div>
                <div class="rule-item-body">
                  <p class="rule-text">{{ item.text }}</p>
                  <div v-if="item.punishment" class="rule-punishment">
                    <span class="punish-label">Покарання:</span>
                    <span class="punish-value">{{ item.punishment }}</span>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  </template>
  
  <script setup>
  import { ref, computed, onMounted } from 'vue'
  
  const searchQuery = ref('')
  const activeSectionId = ref('sec-1')
  
  onMounted(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
  
  const rulesSections = [
    {
      id: 'sec-1',
      icon: '📜',
      shortTitle: '1. Загальні положення',
      title: '1. Загальні положення',
      subtitle: 'Базові принципи користування платформою Chess.ua',
      items: [
        {
          code: '1.1',
          text: 'Реєструючи акаунт, розпочинаючи шахову партію або публікуючи будь-які повідомлення на Chess.ua, користувач автоматично підтверджує, що ознайомлений із цими правилами та зобов’язується їх виконувати.'
        },
        {
          code: '1.2',
          text: 'Незнання правил платформи не звільняє користувача від відповідальності за їх порушення.'
        },
        {
          code: '1.3',
          text: 'Офіційною мовою спілкування, оформлення тем на форумі, описів клубів та звернень до адміністрації є Українська державна мова.'
        },
        {
          code: '1.4',
          text: 'У окремих розділах форуму, турнірах або шахових клубах можуть діяти додаткові локальні правила, якщо вони не суперечать основному регламенту Chess.ua.'
        },
        {
          code: '1.5',
          text: 'Весь контент, який користувач видаляє на форумі, у чатах чи профілі, зберігається в журналі аудиту та може бути перевірений адміністрацією у разі надходження скарги.'
        },
        {
          code: '1.6',
          text: 'Гравець має право оскаржити рішення модератора або адміністратора протягом 5 календарних днів з моменту отримання покарання, надавши аргументи та докази.'
        }
      ]
    },
    {
      id: 'sec-2',
      icon: '♟️',
      shortTitle: '2. Правила під час гри',
      title: '2. Правила під час гри (Fair Play)',
      subtitle: 'Дотримання принципів чесної шахової боротьби',
      items: [
        {
          code: '2.1',
          text: 'Суворо заборонено використовувати шахові рушії (Stockfish, Leela Chess Zero тощо), підказки сторонніх осіб, таблиці ендшпілів або будь-яке стороннє ПЗ під час онлайн-партій.',
          punishment: 'Перманентне блокування акаунту та анулювання рейтингу Elo.'
        },
        {
          code: '2.2',
          text: 'Заборонено штучно накручувати або «переливати» рейтинг Elo (договірні партії, навмисні поразки з твінк-акаунтів або за змовою з іншим гравцем).',
          punishment: 'Обнулення рейтингу Elo + бан від 15 до 30 днів (при повторі — перманентно).'
        },
        {
          code: '2.3',
          text: 'Заборонено навмисно затягувати час у програшній позиції (сидіти до падіння прапорця без ходів, змушуючи суперника чекати хвилинами) або спамити пропозиціями нічиєї.',
          punishment: 'Попередження / Мут у ігровому чаті або бан від 1 до 3 днів.'
        },
        {
          code: '2.4',
          text: 'Заборонено ображати суперника в ігровому чаті, провокувати конфлікти, принижувати за рівень гри чи використовувати нецензурну лексику.',
          punishment: 'Мут від 60 хвилин до 7 днів.'
        },
        {
          code: '2.5',
          text: 'Заборонено використовувати вразливості або баги шахового рушія сайту для отримання переваги. Про знайдені технічні помилки гравець повинен повідомити розробників.',
          punishment: 'Бан від 7 днів до перманентного залежно від критичності.'
        }
      ]
    },
    {
      id: 'sec-3',
      icon: '👤',
      shortTitle: '3. Правила акаунтів',
      title: '3. Правила акаунтів та реєстрації',
      subtitle: 'Вимоги до нікнеймів, аватарів, безпеки та мультиакаунтів',
      items: [
        {
          code: '3.1',
          text: 'Нікнейм облікового запису повинен бути читабельним та не містити нецензурної лексики, образ, погроз чи завуальованих принижень інших гравців.',
          punishment: 'Примусова зміна нікнейму / Бан від 7 днів.'
        },
        {
          code: '3.2',
          text: 'Заборонено встановлювати на аватар, банер профілю або у підпис символіку тоталітарних режимів, нацистські чи расистські гасла, порнографічні матеріали та шок-контент.',
          punishment: 'Видалення медіа + блокування від 30 днів до перманентного.'
        },
        {
          code: '3.3',
          text: 'Заборонено реєструвати акаунт із нікнеймом або аватаром, що імітує обліковий запис адміністратора, розробника або іншого відомого гравця з метою введення в оману.',
          punishment: 'Перманентне блокування фейкового акаунту.'
        },
        {
          code: '3.4',
          text: 'Заборонено мати декілька акаунтів (мультиакаунти) для обходу блокування, накрутки реакцій або участі в одному турнірі. Дозволено створити тимчасовий акаунт виключно для подання апеляції на бан.',
          punishment: 'Перманентний бан усіх додаткових акаунтів.'
        },
        {
          code: '3.5',
          text: 'Заборонено передавати, продавати або обмінювати власний акаунт третім особам. Усю відповідальність за дії, вчинені з облікового запису, несе його власник.',
          punishment: 'Перманентне блокування акаунту.'
        },
        {
          code: '3.6',
          text: 'Заборонені будь-які спроби злому, фішингу або отримання несанкціонованого доступу до акаунтів інших користувачів платформи.',
          punishment: 'Перманентне блокування без права на амністію.'
        }
      ]
    },
    {
      id: 'sec-4',
      icon: '🛡️',
      shortTitle: '4. Правила клубів',
      title: '4. Правила шахових клубів',
      subtitle: 'Створення, оформлення та адміністрування спільнот',
      items: [
        {
          code: '4.1',
          text: 'Назва клубу, його емблема та опис повинні відповідати загальним правилам платформи: заборонено образи, дискримінацію, політичну агітацію та заборонену символіку.',
          punishment: 'Видалення клубу та бан засновника від 7 до 30 днів.'
        },
        {
          code: '4.2',
          text: 'Засновник клубу несе відповідальність за порядок у внутрішньому обговоренні клубу та має право самостійно визначати тип доступу (відкритий або закритий) і критерії прийому учасників.'
        },
        {
          code: '4.3',
          text: 'У внутрішньому чаті клубу заборонено спам, рекламу сторонніх ресурсів, розпалювання ворожнечі та поширення особистих даних гравців.',
          punishment: 'Мут або блокування акаунту порушника.'
        },
        {
          code: '4.4',
          text: 'Заборонено створювати дублюючі або фейкові клуби-клони, що копіюють назву та емблему офіційних клубів адміністрації або відомих спільнот Chess.ua.',
          punishment: 'Видалення клубу-клону + попередження власнику.'
        }
      ]
    },
    {
      id: 'sec-5',
      icon: '💬',
      shortTitle: '5. Правила форуму',
      title: '5. Правила форуму та спілкування',
      subtitle: 'Створення тем, публікація відповідей, скріншотів та поведінка у спільноті',
      items: [
        {
          code: '5.1',
          text: 'Заборонено публікацію контенту, пов’язаного з нацизмом, расизмом, ксенофобією або розпалюванням міжнаціональної ворожнечі у будь-яких проявах.',
          punishment: 'Бан на 30 днів або перманентне блокування.'
        },
        {
          code: '5.2',
          text: 'Заборонено оффтоп (повідомлення, що не стосуються теми обговорення), флуд та публікацію беззмістовних повідомлень.',
          punishment: 'Видалення повідомлення та попередження / Мут на 60 хвилин.'
        },
        {
          code: '5.3',
          text: 'Заборонено створювати 3 і більше однотипних тем із однаковою суттю протягом одного дня (флуд темами), а також надмірно «піднімати» теми (писати «Up», «Ап», «Ну що там» більше 1 разу на добу).',
          punishment: 'Видалення тем + бан від 1 до 5 днів.'
        },
        {
          code: '5.4',
          text: 'Суворо заборонено ображати користувачів, їхніх рідних, тролити, цькувати або відкрито провокувати на конфлікт як на форумі, так і на стінах профілів.',
          punishment: 'Мут або бан від 7 до 15 днів (за образу рідних — до 30 днів).'
        },
        {
          code: '5.5',
          text: 'Заборонено рекламувати сторонні проєкти, сервери, Telegram-канали або комерційні ресурси без погодження з керівництвом Chess.ua.',
          punishment: 'Перманентне блокування без можливості оскарження.'
        },
        {
          code: '5.6',
          text: 'Заборонено зловживати Caps Lock, писати транслітом або використовувати форматування тексту, яке ускладнює читання повідомлення іншими користувачами.',
          punishment: 'Попередження / Видалення повідомлення.'
        },
        {
          code: '5.7',
          text: 'Заборонено поширювати конфіденційну чи особисту інформацію про людину (доксинг, фото, номери телефонів, адреси) без її згоди, а також погрожувати розправою в реальному житті.',
          punishment: 'Перманентне блокування без можливості оскарження.'
        },
        {
          code: '5.8',
          text: 'Зображення у темах та скаргах повинні завантажуватися у форматах .jpg (.jpeg), .png або .gif. Якщо доказів багато, їх слід оформлювати компактно у вигляді посилань або спойлерів.'
        }
      ]
    },
    {
      id: 'sec-6',
      icon: '👑',
      shortTitle: '6. Правила адміністрації',
      title: '6. Правила роботи адміністрації та модераторів',
      subtitle: 'Обов’язки, повноваження та етика представників команди Chess.ua',
      items: [
        {
          code: '6.1',
          text: 'Адміністратор та модератор зобов’язані бути неупередженими, об’єктивними та ввічливими у спілкуванні з усіма гравцями платформи незалежно від їхнього рейтингу чи статусу.'
        },
        {
          code: '6.2',
          text: 'При видачі муту або блокування адміністратор зобов’язаний вказати коректну та зрозумілу причину покарання з посиланням на відповідний пункт правил.'
        },
        {
          code: '6.3',
          text: 'У виняткових та нестандартних ситуаціях, не описаних прямо у регламенті, старша адміністрація має право видати покарання на власний розсуд в інтересах безпеки спільноти.'
        },
        {
          code: '6.4',
          text: 'Адміністрації суворо заборонено зловживати службовими повноваженнями, видавати ролі чи покарання з особистої неприязні, а також розголошувати закриту службову інформацію.',
          punishment: 'Зняття з посади та блокування облікового запису.'
        },
        {
          code: '6.5',
          text: 'Масова розсилка сповіщень на всю платформу дозволена виключно від рівня Адміністратора і вище та лише для важливих оголошень, турнірів або технічних оновлень.'
        }
      ]
    },
    {
      id: 'sec-7',
      icon: '🔄',
      shortTitle: '7. Внесення змін',
      title: '7. Правила внесення змін до правил Chess.UA',
      subtitle: 'Порядок оновлення регламенту та набуття чинності нових норм',
      items: [
        {
          code: '7.1',
          text: 'Виключне право на редагування, доповнення або скасування пунктів цих правил належить Головному розробнику та керівництву проєкту Chess.ua.'
        },
        {
          code: '7.2',
          text: 'Правила платформи можуть бути змінені або доповнені в будь-який момент. Нова редакція набуває чинності з моменту її публікації на цій сторінці.'
        },
        {
          code: '7.3',
          text: 'Про суттєві зміни у правилах чесної гри, рейтингової системи або форуму адміністрація інформує спільноту через розділ новин або масове сповіщення (🔔).'
        },
        {
          code: '7.4',
          text: 'Закон зворотної сили не має: гравець не може бути покараний за дію, яка на момент її вчинення не вважалася порушенням, за винятком використання читів та шкоди безпеці платформи.'
        }
      ]
    }
  ]
  
  const filteredSections = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    if (!q) return rulesSections
  
    return rulesSections
      .map((sec) => {
        const titleMatch = sec.title.toLowerCase().includes(q)
        if (titleMatch) return sec
  
        const matchedItems = sec.items.filter(
          (item) =>
            item.code.toLowerCase().includes(q) ||
            item.text.toLowerCase().includes(q) ||
            (item.punishment && item.punishment.toLowerCase().includes(q))
        )
        return {
          ...sec,
          items: matchedItems
        }
      })
      .filter((sec) => sec.items.length > 0)
  })
  
  const scrollToRuleSection = (sectionId) => {
    activeSectionId.value = sectionId
    const el = document.getElementById(sectionId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }
  </script>
  
  <style scoped>
  .rules-page {
    color: #ffffff;
    padding: 24px 20px 56px;
  }
  
  .rules-container {
    max-width: 1020px;
    margin: 0 auto;
  }
  
  /* Верхній банер */
  .rules-hero {
    background: linear-gradient(135deg, #211f1c 0%, #1a1917 100%);
    border: 1px solid #312e2b;
    border-radius: 12px;
    padding: 24px 26px;
    margin-bottom: 16px;
  }
  
  .rules-hero-badge {
    display: inline-block;
    background: rgba(129, 182, 76, 0.18);
    border: 1px solid rgba(129, 182, 76, 0.45);
    color: #a3e635;
    font-size: 12px;
    font-weight: 800;
    padding: 4px 10px;
    border-radius: 6px;
    margin-bottom: 10px;
  }
  
  .rules-hero h1 {
    margin: 0 0 8px;
    font-size: 28px;
    font-weight: 900;
    letter-spacing: -0.3px;
  }
  
  .rules-hero p {
    margin: 0 0 18px;
    font-size: 14.5px;
    color: #bababa;
    line-height: 1.55;
    max-width: 780px;
  }
  
  /* Швидка навігація (якорі) */
  .rules-toc {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  
  .toc-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #262421;
    border: 1px solid #3c3a37;
    color: #e5e7eb;
    padding: 7px 12px;
    border-radius: 7px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s, color 0.15s;
  }
  
  .toc-chip:hover,
  .toc-chip.active {
    border-color: #81b64c;
    background: rgba(129, 182, 76, 0.16);
    color: #ffffff;
  }
  
  /* Пошук */
  .rules-search-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #211f1c;
    border: 1px solid #3c3a37;
    border-radius: 9px;
    padding: 10px 14px;
    margin-bottom: 20px;
  }
  
  .rules-search-bar:focus-within {
    border-color: #81b64c;
  }
  
  .search-ico {
    font-size: 15px;
    opacity: 0.75;
  }
  
  .rules-search-bar input {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    color: #ffffff;
    font-size: 14px;
  }
  
  .clear-search-btn {
    background: #312e2b;
    border: none;
    color: #d1d5db;
    width: 24px;
    height: 24px;
    border-radius: 5px;
    cursor: pointer;
    font-size: 12px;
  }
  
  .rules-empty {
    background: #211f1c;
    border: 1px solid #312e2b;
    border-radius: 10px;
    padding: 36px 20px;
    text-align: center;
    color: #989795;
    font-size: 14.5px;
  }
  
  /* Картки розділів */
  .rules-sections-list {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  
  .rule-section-card {
    background: #211f1c;
    border: 1px solid #312e2b;
    border-radius: 12px;
    overflow: hidden;
    scroll-margin-top: 20px;
  }
  
  .section-header {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 16px 20px;
    background: #1a1917;
    border-bottom: 1px solid #312e2b;
  }
  
  .section-icon {
    width: 40px;
    height: 40px;
    border-radius: 9px;
    background: #262421;
    border: 1px solid #3c3a37;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    flex-shrink: 0;
  }
  
  .section-header h2 {
    margin: 0;
    font-size: 18px;
    font-weight: 900;
    color: #ffffff;
  }
  
  .section-header p {
    margin: 2px 0 0;
    font-size: 12.5px;
    color: #989795;
  }
  
  /* Окремі пункти правил */
  .rule-items-list {
    display: flex;
    flex-direction: column;
  }
  
  .rule-item-row {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 14px 20px;
    border-bottom: 1px solid #2b2926;
    transition: background 0.14s;
  }
  
  .rule-item-row:last-child {
    border-bottom: none;
  }
  
  .rule-item-row:hover {
    background: rgba(255, 255, 255, 0.02);
  }
  
  .rule-code-badge {
    min-width: 44px;
    text-align: center;
    background: #2c2926;
    border: 1px solid #3f3c38;
    color: #81b64c;
    font-weight: 900;
    font-size: 13px;
    padding: 4px 8px;
    border-radius: 6px;
    flex-shrink: 0;
    margin-top: 1px;
  }
  
  .rule-item-body {
    flex: 1;
  }
  
  .rule-text {
    margin: 0;
    font-size: 14px;
    color: #e5e7eb;
    line-height: 1.55;
  }
  
  .rule-punishment {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
    background: rgba(220, 38, 38, 0.14);
    border: 1px solid rgba(239, 68, 68, 0.35);
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 12.5px;
  }
  
  .punish-label {
    font-weight: 800;
    color: #fca5a5;
  }
  
  .punish-value {
    color: #fecaca;
    font-weight: 600;
  }
  
  @media (max-width: 700px) {
    .rules-page {
      padding: 16px 12px 40px;
    }
  
    .rules-hero {
      padding: 18px 16px;
    }
  
    .rules-hero h1 {
      font-size: 22px;
    }
  
    .rule-item-row {
      padding: 12px 14px;
      gap: 10px;
    }
  }
  </style>