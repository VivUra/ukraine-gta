<template>
  <section class="news-section">
    <div class="container">
      <div class="section-top">
        <h2 class="section-title">
          Новини <span class="text-accent">Chess.ua</span>
        </h2>
        <p class="section-subtitle">
          Останні оновлення платформи, анонси турнірів та шахові події
        </p>
      </div>

      <Swiper
        :breakpoints="breakpoints"
        :slides-per-view="1.15"
        :space-between="16"
        class="chess-news-swiper"
      >
        <SwiperSlide v-for="item in newsList" :key="item.id">
          <NewsCard
            :image="item.image"
            :title="item.title"
            :description="item.description"
            :date="item.date"
            :link="item.link"
            @open-news="$emit('open-news', item)"
          />
        </SwiperSlide>
      </Swiper>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import NewsCard from './NewsCard.vue'
import { Swiper, SwiperSlide } from 'swiper/vue'
import 'swiper/css'

defineEmits(['open-news'])

const breakpoints = {
  480: {
    slidesPerView: 1.5,
    spaceBetween: 16
  },
  640: {
    slidesPerView: 2,
    spaceBetween: 18
  },
  900: {
    slidesPerView: 3,
    spaceBetween: 20
  },
  1150: {
    slidesPerView: 4,
    spaceBetween: 20
  }
}

const newsList = ref([
  {
    id: 1,
    image: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?q=80&w=600&auto=format&fit=crop',
    title: 'Запуск рейтингової системи Elo на Chess.ua',
    description: 'Змагайся в онлайн-партіях, накопичуй переможні очки та піднімайся у загальній таблиці українських шахістів.',
    date: '29.11.2026',
    link: '#'
  },
  {
    id: 2,
    image: 'https://images.unsplash.com/photo-1586165368502-1bad197a6461?q=80&w=600&auto=format&fit=crop',
    title: 'Нові тактичні задачі: мат у 2 та 3 ходи',
    description: 'Додано нову добірку комбінаційних позицій для тренування бачення дошки та розрахунку варіантів у мітельшпілі.',
    date: '24.11.2026',
    link: '#'
  },
  {
    id: 3,
    image: 'https://images.unsplash.com/photo-1560174038-da43ac74f01b?q=80&w=600&auto=format&fit=crop',
    title: 'Відкритий вікенд-турнір із бліцу 3+2',
    description: 'Запрошуємо всіх зареєстрованих гравців взяти участь у суботньому бліц-турнірі. Реєстрація відкрита у розділі змагань.',
    date: '18.11.2026',
    link: '#'
  },
  {
    id: 4,
    image: 'https://images.unsplash.com/photo-1580541832626-2a7131ee809f?q=80&w=600&auto=format&fit=crop',
    title: 'Оновлення форуму: розбір партій та дебютів',
    description: 'Тепер ви можете публікувати власні партії на форумі, ділитися знахідками у Сицилійському захисті та обговорювати стратегії.',
    date: '12.11.2026',
    link: '#'
  }
])
</script>

<style scoped>
.news-section {
  background-color: #1a1917;
  padding: 56px 0;
  border-bottom: 1px solid #312e2b;
  overflow: hidden;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

.section-top {
  margin-bottom: 28px;
}

.section-title {
  font-size: 32px;
  font-weight: 900;
  color: #ffffff;
  margin: 0 0 8px 0;
  letter-spacing: -0.3px;
}

.text-accent {
  color: #81b64c;
}

.section-subtitle {
  margin: 0;
  font-size: 14.5px;
  color: #989795;
}

.chess-news-swiper {
  padding-bottom: 6px;
}

@media (max-width: 768px) {
  .news-section {
    padding: 40px 0;
  }

  .container {
    padding: 0 16px;
  }

  .section-title {
    font-size: 26px;
  }
}
</style>