<template>
  <div class="unified-profile-page">
    <!-- Кнопка повернення до форуму (показується, коли профіль відкрито з форуму) -->
    <div v-if="showBackToForum" class="profile-nav-bar">
      <button type="button" class="btn-back-forum" @click="$emit('close')">
        <Icon icon="mdi:arrow-left" /> Назад до форуму
      </button>
    </div>

    <!-- ШАПКА ПРОФІЛЮ (БАНЕР + СТИЛЬ CHESS.COM) -->
    <div class="profile-hero-card">
      <div class="profile-banner-strip" :style="bannerStyle">
        <div class="banner-gradient-mask"></div>
        <button
          v-if="canEditProfile"
          type="button"
          class="btn-edit-banner"
          @click="isBannerModalOpen = true"
        >
          <Icon icon="mdi:image-edit-outline" /> Банер
        </button>
      </div>

      <div class="profile-hero-main">
        <div class="profile-hero-left">
          <div class="profile-avatar-box">
            <img v-if="resolvedAvatar" :src="resolvedAvatar" :alt="targetUser.nickname" />
            <span v-else class="avatar-letter">
              {{ targetUser.nickname.charAt(0).toUpperCase() }}
            </span>
          </div>

          <div class="profile-identity">
            <div class="profile-nick-row">
              <h1 class="profile-nick">{{ targetUser.nickname }}</h1>
              <span class="ua-flag" title="Україна">🇺🇦</span>

              <!-- УСІ ОСНОВНІ РОЛІ КОРИСТУВАЧА -->
              <span
                v-for="r in userRoles"
                :key="r.id"
                class="chess-role-banner"
                :class="r.cssClass"
              >
                {{ r.label }}
              </span>

              <!-- ДОДАТКОВІ БЕЙДЖІ (БЛОГЕР, ДОНАТЕР) -->
              <span
                v-for="badge in extraBadges"
                :key="badge.id"
                class="chess-extra-badge inline-badge"
                :class="badge.cssClass"
              >
                {{ badge.label }}
              </span>
            </div>

            <div class="profile-sub-row">
              <span v-if="targetUser.realName" class="real-name">{{ targetUser.realName }}</span>
              <span class="location-tag">
                <Icon icon="mdi:map-marker" /> {{ targetUser.city || 'Україна' }}
              </span>
            </div>

            <div class="profile-rank-row">
              <span>{{ targetUser.title || 'Шахіст Chess.ua' }}</span>
              <button
                v-if="canEditProfile"
                type="button"
                class="inline-edit-ico"
                title="Редагувати профіль"
                @click="openEditModal"
              >
                <Icon icon="mdi:pencil-outline" />
              </button>
            </div>

            <div class="profile-meta-stats">
              <span>Приєднався {{ targetUser.createdAt?.split(',')[0] || '2026 р.' }}</span>
              <span><strong>{{ communityFriends.length }}</strong> друзів</span>
              <span><strong>{{ allUserPosts.length }}</strong> дописів</span>
              <span><strong>{{ targetUser.points || 10 }}</strong> балів</span>
              <span class="online-status">
                <span class="dot-online"></span> Зараз онлайн
              </span>
            </div>
          </div>
        </div>

        <div class="profile-hero-right">
          <button
            v-if="canEditProfile"
            type="button"
            class="btn-edit-profile"
            @click="openEditModal"
          >
            <Icon icon="mdi:pencil" /> Редагувати профіль
          </button>

          <div v-else class="hero-guest-actions">
            <button
              v-if="currentUser"
              type="button"
              class="btn-edit-profile"
              :class="{ 'is-friend-btn': isFriendWithTarget }"
              @click="toggleFriendStatus"
            >
              {{ isFriendWithTarget ? '✓ У друзях' : '+ Додати в друзі' }}
            </button>

            <button
              type="button"
              class="btn-play-green-sm"
              @click="$emit('start-game')"
            >
              ♞ Кинути виклик
            </button>
          </div>
        </div>
      </div>

      <!-- ВКЛАДКИ ПРОФІЛЮ -->
      <nav class="profile-tabs-bar">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="profile-tab-btn"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </nav>
    </div>

    <div v-if="saveSuccess" class="save-toast">
      ✓ Зміни профілю збережено!
    </div>

    <!-- ==================== 1. ОГЛЯД (CHESS.COM) ==================== -->
    <div v-if="activeTab === 'overview'" class="profile-grid">
      <div class="profile-col-main">
        <div class="rating-cards-row">
          <div class="rating-card" @click="activeTab = 'stats'">
            <div class="rc-top">
              <span class="rc-icon">⏱️</span>
              <div>
                <div class="rc-label">Рапід</div>
                <div class="rc-value-row">
                  <span class="rc-val">{{ rapidElo }}</span>
                  <span class="rc-delta">+{{ (targetUser.wins || 0) * 8 }}</span>
                </div>
              </div>
            </div>
            <svg class="sparkline" viewBox="0 0 120 28" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke="#81b64c"
                stroke-width="2"
                points="0,24 22,22 45,23 65,15 88,16 105,8 120,6"
              />
            </svg>
          </div>

          <div class="rating-card" @click="activeTab = 'stats'">
            <div class="rc-top">
              <span class="rc-icon">⚡</span>
              <div>
                <div class="rc-label">Бліц</div>
                <div class="rc-value-row">
                  <span class="rc-val">{{ blitzElo }}</span>
                  <span class="rc-delta">+{{ (targetUser.wins || 0) * 5 }}</span>
                </div>
              </div>
            </div>
            <svg class="sparkline" viewBox="0 0 120 28" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke="#facc15"
                stroke-width="2"
                points="0,20 25,21 50,19 75,22 95,14 110,16 120,7"
              />
            </svg>
          </div>

          <div class="rating-card" @click="$emit('open-puzzles')">
            <div class="rc-top">
              <span class="rc-icon">🧩</span>
              <div>
                <div class="rc-label">Головоломки</div>
                <div class="rc-value-row">
                  <span class="rc-val">{{ puzzleElo }}</span>
                  <span class="rc-delta">+{{ (targetUser.puzzlesSolved || 0) * 15 }}</span>
                </div>
              </div>
            </div>
            <svg class="sparkline" viewBox="0 0 120 28" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke="#fb923c"
                stroke-width="2"
                points="0,25 30,20 55,17 85,12 105,10 120,9"
              />
            </svg>
          </div>
        </div>

        <div class="panel-box">
          <div class="panel-box-head">
            <h3>Щоденні партії (0)</h3>
          </div>
          <div class="daily-empty-banner">
            <span>У вас немає незавершених щоденних партій.</span>
            <button type="button" class="btn-play-green-sm" @click="$emit('start-game')">
              Грайте
            </button>
          </div>
        </div>

        <div class="panel-box">
          <div class="panel-box-head">
            <h3>Історія партій ({{ totalGames }})</h3>
            <button type="button" class="link-more" @click="activeTab = 'stats'">
              Докладніше ›
            </button>
          </div>

          <div class="stats-summary-strip">
            <div class="stat-pill win">
              <span>Перемоги</span>
              <strong>{{ targetUser.wins || 0 }}</strong>
            </div>
            <div class="stat-pill draw">
              <span>Нічиї</span>
              <strong>{{ targetUser.draws || 0 }}</strong>
            </div>
            <div class="stat-pill loss">
              <span>Поразки</span>
              <strong>{{ targetUser.losses || 0 }}</strong>
            </div>
            <div class="stat-pill puzzles">
              <span>Задачі</span>
              <strong>{{ targetUser.puzzlesSolved || 0 }}</strong>
            </div>
          </div>

          <div v-if="targetUser.about || targetUser.signature" class="about-mini-box">
            <p v-if="targetUser.about">{{ targetUser.about }}</p>
            <div v-if="targetUser.signature" class="sig-preview">{{ targetUser.signature }}</div>
          </div>
        </div>
      </div>

      <!-- ПРАВА КОЛОНКА -->
      <aside class="profile-col-side">
        <div class="side-widget">
          <div class="streak-row">
            <span class="fire-ico">🔥</span>
            <div>
              <strong>Рейтинг Elo: {{ rapidElo }}</strong>
              <div class="muted-xs">Реакцій на форумі: {{ targetUser.reactions || 0 }}</div>
            </div>
          </div>
          <div class="league-row">
            <span class="league-ico">💎</span>
            <div>
              <strong>Ліга Chess.ua</strong>
              <div class="muted-xs">{{ userRoles.map((r) => r.label).join(', ') }}</div>
            </div>
          </div>
        </div>

        <div class="side-widget">
          <div class="side-widget-head">
            <span>Друзі <small>{{ communityFriends.length }}</small></span>
            <button type="button" class="link-xs" @click="activeTab = 'friends'">Усі</button>
          </div>
          <div v-if="communityFriends.length > 0" class="friends-mini-grid">
            <div
              v-for="friend in communityFriends.slice(0, 10)"
              :key="friend.id"
              class="friend-mini-tile"
              :title="`${friend.nickname} (${friend.elo || 1200})`"
              @click="$emit('open-profile', friend.nickname)"
            >
              <img v-if="friend.avatarUrl" :src="friend.avatarUrl" :alt="friend.nickname" />
              <span v-else>{{ friend.nickname.charAt(0).toUpperCase() }}</span>
            </div>
          </div>
          <div v-else class="muted-xs">
            Список друзів порожній
          </div>
        </div>

        <div class="side-widget">
          <div class="side-widget-head">
            <span>Нагороди <small>{{ awardsList.length }}</small></span>
            <button type="button" class="link-xs" @click="activeTab = 'awards'">Усі</button>
          </div>
          <div class="awards-mini-row">
            <div
              v-for="aw in awardsList.slice(0, 3)"
              :key="aw.id"
              class="award-badge-card"
              :style="{ borderColor: aw.color }"
              :title="aw.title"
            >
              <span class="aw-ico">{{ aw.icon }}</span>
              <span class="aw-cnt">{{ aw.count }}</span>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- ==================== 2. ЗАПИСИ ПРОФІЛЮ (СТІНА ФОРУМУ) ==================== -->
    <div v-else-if="activeTab === 'wall'" class="xf-wall-section">
      <div v-if="currentUser && !isCurrentUserMuted" class="wall-composer-card">
        <div class="wall-composer-avatar">
          <img
            v-if="currentUser.avatarUrl || (isOwnProfile && resolvedAvatar)"
            :src="currentUser.avatarUrl || resolvedAvatar"
            alt="Avatar"
          />
          <span v-else>{{ currentUser.nickname.charAt(0).toUpperCase() }}</span>
        </div>

        <form @submit.prevent="handlePublishWallPost" class="wall-composer-form">
          <RichTextEditor
            v-model="wallPostText"
            :rows="4"
            :placeholder="isOwnProfile ? 'Поділіться шаховими думками чи статусом...' : `Залишити запис на стіні ${targetUser.nickname}...`"
          />
          <div class="wall-composer-actions">
            <button type="submit" class="btn-wall-submit">
              <Icon icon="mdi:send" /> Опублікувати
            </button>
          </div>
        </form>
      </div>

      <div v-if="userWallPosts.length === 0" class="empty-wall-box">
        На стіні профілю {{ targetUser.nickname }} ще немає жодного запису.
      </div>

      <div v-for="post in userWallPosts" :key="post.id" class="wall-post-card">
        <div class="wall-post-avatar" @click="$emit('open-profile', post.author)">
          <img
            v-if="getLiveAvatar(post.author, post.authorAvatar)"
            :src="getLiveAvatar(post.author, post.authorAvatar)"
            alt="Avatar"
          />
          <span v-else>{{ post.author.charAt(0).toUpperCase() }}</span>
        </div>

        <div class="wall-post-main">
          <div class="wall-post-head">
            <div class="wall-post-author-line">
              <span class="wall-author-link" @click="$emit('open-profile', post.author)">
                {{ post.author }}
              </span>
              <span class="wall-post-date">{{ post.dateText }}</span>
            </div>

            <button
              v-if="canDeleteWallPost(post)"
              type="button"
              class="btn-wall-delete"
              title="Видалити запис"
              @click="deleteProfilePost(post.id)"
            >
              Видалити
            </button>
          </div>

          <div
            class="wall-post-body formatted-content"
            v-html="renderBbCodeHtml(post.content)"
          ></div>

          <div v-if="post.comments?.length" class="wall-comments-list">
            <div v-for="c in post.comments" :key="c.id" class="wall-comment-item">
              <strong class="wall-author-link" @click="$emit('open-profile', c.author)">
                {{ c.author }}:
              </strong>
              <span>{{ c.text }}</span>
              <span class="comment-date">{{ c.dateText }}</span>
            </div>
          </div>

          <form
            v-if="currentUser && !isCurrentUserMuted"
            @submit.prevent="handleSendComment(post.id)"
            class="wall-comment-form"
          >
            <input
              v-model="commentInputs[post.id]"
              type="text"
              placeholder="Написати коментар..."
            />
            <button type="submit">Коментувати</button>
          </form>
        </div>
      </div>
    </div>

    <!-- ==================== 3. ДОСЯГНЕННЯ (ГРАМОТИ ТА СВІДОЦТВА) ==================== -->
    <div v-else-if="activeTab === 'achievements'" class="panel-box">
      <div class="panel-box-head">
        <h3>Досягнення ({{ userAchievements.length }})</h3>
        <button
          v-if="canEditProfile"
          type="button"
          class="btn-play-green-sm"
          @click="openAchievementModal"
        >
          + Додати досягнення
        </button>
      </div>

      <div v-if="userAchievements.length === 0" class="empty-wall-box">
        {{
          canEditProfile
            ? 'Додайте фото ваших грамот, дипломів або свідоцтв про здобуття шахових розрядів із реального життя!'
            : `Користувач ${targetUser.nickname} ще не додав фото своїх досягнень.`
        }}
      </div>

      <div v-else class="achievements-photo-grid">
        <div
          v-for="item in userAchievements"
          :key="item.id"
          class="achievement-photo-card"
        >
          <div class="ach-img-wrap" @click="lightboxAchievement = item">
            <img :src="item.imageUrl" :alt="item.title" loading="lazy" />
            <div class="ach-zoom-hint">
              <Icon icon="mdi:magnify-plus-outline" /> Переглянути
            </div>
          </div>

          <div class="ach-card-body">
            <div class="ach-card-title">{{ item.title }}</div>
            <div v-if="item.dateText" class="ach-card-date">{{ item.dateText }}</div>
            <p v-if="item.description" class="ach-card-desc">{{ item.description }}</p>

            <button
              v-if="canEditProfile"
              type="button"
              class="btn-ach-delete"
              @click="deleteAchievement(item.id)"
            >
              <Icon icon="mdi:trash-can-outline" /> Видалити
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== 4. СТАТИСТИКА ==================== -->
    <div v-else-if="activeTab === 'stats'" class="panel-box">
      <div class="panel-box-head">
        <h3>Статистика гравця</h3>
      </div>

      <table class="chess-stats-table">
        <thead>
          <tr>
            <th>Тип гри</th>
            <th>Рейтинг</th>
            <th>Перемоги</th>
            <th>Нічиї</th>
            <th>Поразки</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>⏱️ <strong>Рапід</strong></td>
            <td class="green-bold">{{ rapidElo }}</td>
            <td>{{ targetUser.wins || 0 }}</td>
            <td>{{ targetUser.draws || 0 }}</td>
            <td>{{ targetUser.losses || 0 }}</td>
          </tr>
          <tr>
            <td>⚡ <strong>Бліц</strong></td>
            <td class="green-bold">{{ blitzElo }}</td>
            <td>{{ Math.floor((targetUser.wins || 0) / 2) }}</td>
            <td>{{ targetUser.draws || 0 }}</td>
            <td>{{ Math.floor((targetUser.losses || 0) / 2) }}</td>
          </tr>
          <tr>
            <td>🧩 <strong>Головоломки</strong></td>
            <td class="green-bold">{{ puzzleElo }}</td>
            <td colspan="3">Розв'язано задач: <strong>{{ targetUser.puzzlesSolved || 0 }}</strong></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- ==================== 5. ПУБЛІКАЦІЇ НА ФОРУМІ ==================== -->
    <div v-else-if="activeTab === 'posts'" class="xf-user-posts-section">
      <div class="posts-results-header">
        <h3>Усі дописи гравця {{ targetUser.nickname }} ({{ allUserPosts.length }})</h3>
      </div>

      <div v-if="allUserPosts.length === 0" class="empty-wall-box">
        Цей шахіст ще не залишав дописів на форумі.
      </div>

      <div
        v-for="item in allUserPosts"
        :key="item.uid"
        class="search-result-card"
        @click="handleOpenTopic(item.topicId)"
      >
        <div class="sr-avatar">
          <img v-if="resolvedAvatar" :src="resolvedAvatar" alt="Avatar" />
          <span v-else>{{ targetUser.nickname.charAt(0).toUpperCase() }}</span>
        </div>

        <div class="sr-body">
          <div class="sr-title-row">
            <span v-if="item.prefix" class="sr-prefix" :class="getPrefixClass(item.prefix)">
              {{ item.prefix }}
            </span>
            <span class="sr-topic-title">{{ item.topicTitle }}</span>
          </div>

          <p class="sr-snippet">{{ stripBbCodes(item.content) }}</p>

          <div class="sr-meta">
            <span class="sr-nick">{{ targetUser.nickname }}</span>
            <span>•</span>
            <span>{{ item.type === 'topic' ? 'Тема' : 'Відповідь у темі' }}</span>
            <span>•</span>
            <span>{{ item.dateText }}</span>
            <span>•</span>
            <span>Розділ: {{ item.nodeTitle }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== 6. ДРУЗІ ==================== -->
    <div v-else-if="activeTab === 'friends'" class="panel-box">
      <div class="panel-box-head">
        <h3>Друзі гравця ({{ communityFriends.length }})</h3>
      </div>

      <div class="friends-search-bar">
        <Icon icon="mdi:magnify" />
        <input
          v-model="friendsSearch"
          type="text"
          placeholder="Пошук серед друзів або пошук нових гравців за нікнеймом..."
        />
      </div>

      <div class="friends-full-list">
        <div v-for="fr in communityFriends" :key="fr.id" class="friend-list-row">
          <div class="friend-row-left" @click="$emit('open-profile', fr.nickname)">
            <div class="friend-row-avatar">
              <img v-if="fr.avatarUrl" :src="fr.avatarUrl" :alt="fr.nickname" />
              <span v-else>{{ fr.nickname.charAt(0).toUpperCase() }}</span>
            </div>
            <div>
              <div class="friend-nick">
                {{ fr.nickname }} 🇺🇦
                <span class="friend-elo-tag">({{ fr.elo || 1200 }})</span>
              </div>
              <div class="muted-xs">{{ fr.realName || fr.title || 'Шахіст Chess.ua' }}</div>
            </div>
          </div>

          <div class="friend-row-btns">
            <button
              v-if="isOwnProfile"
              type="button"
              class="btn-edit-profile"
              @click="removeFriendByNick(fr.nickname)"
            >
              Видалити
            </button>
            <button type="button" class="btn-play-green-sm" @click="$emit('start-game')">
              ♞ Виклик
            </button>
          </div>
        </div>

        <div v-if="communityFriends.length === 0 && !friendsSearch.trim()" class="empty-wall-box">
          У списку друзів поки що порожньо. Введіть нікнейм гравця у пошук вище або натисніть «+ Додати в друзі» в його профілі!
        </div>
      </div>

      <!-- Результати глобального пошуку нових друзів -->
      <div v-if="searchedGlobalUsers.length > 0" class="friends-full-list global-search-list">
        <div class="muted-xs">Знайдені гравці на платформі:</div>
        <div v-for="usr in searchedGlobalUsers" :key="usr.id" class="friend-list-row">
          <div class="friend-row-left" @click="$emit('open-profile', usr.nickname)">
            <div class="friend-row-avatar">
              <img v-if="usr.avatarUrl" :src="usr.avatarUrl" :alt="usr.nickname" />
              <span v-else>{{ usr.nickname.charAt(0).toUpperCase() }}</span>
            </div>
            <div>
              <div class="friend-nick">
                {{ usr.nickname }} 🇺🇦
                <span class="friend-elo-tag">({{ usr.elo || 1200 }})</span>
              </div>
              <div class="muted-xs">{{ usr.realName || usr.title || 'Шахіст Chess.ua' }}</div>
            </div>
          </div>

          <button
            v-if="currentUser"
            type="button"
            class="btn-play-green-sm"
            @click="addFriendByNick(usr.nickname)"
          >
            + Додати в друзі
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== 7. НАГОРОДИ ==================== -->
    <div v-else-if="activeTab === 'awards'" class="panel-box">
      <div class="panel-box-head">
        <h3>Нагороди ({{ awardsList.length }})</h3>
      </div>

      <div class="awards-full-grid">
        <div
          v-for="aw in awardsList"
          :key="aw.id"
          class="award-full-card"
          :style="{ borderColor: aw.color }"
        >
          <div class="aw-full-icon">{{ aw.icon }}</div>
          <div class="aw-full-title">{{ aw.title }}</div>
          <span class="aw-full-badge">x{{ aw.count }}</span>
        </div>
      </div>
    </div>

    <!-- ==================== МОДАЛКА РЕДАГУВАННЯ ПРОФІЛЮ ==================== -->
    <div v-if="canEditProfile && isEditModalOpen" class="modal-overlay" @click.self="isEditModalOpen = false">
      <div class="banner-modal-box">
        <h3>Редагувати профіль</h3>

        <label>Ім'я та прізвище</label>
        <input v-model="editForm.realName" type="text" placeholder="Наприклад: Юра Кондрацький" />

        <label>Місто</label>
        <input v-model="editForm.city" type="text" placeholder="Наприклад: Тернопіль" />

        <label>Шаховий розряд / статус під ніком</label>
        <input v-model="editForm.title" type="text" placeholder="Наприклад: II розряд" />

        <label>URL аватара</label>
        <input v-model="editForm.avatarUrl" type="url" placeholder="https://..." />

        <label>Про себе</label>
        <textarea v-model="editForm.about" rows="2" placeholder="Коротко про себе..."></textarea>

        <label>Підпис на форумі</label>
        <input v-model="editForm.signature" type="text" placeholder="Ваш підпис під повідомленнями" />

        <div class="banner-modal-actions">
          <button type="button" class="btn-cancel" @click="isEditModalOpen = false">
            Скасувати
          </button>
          <button type="button" class="btn-save" @click="saveProfileChanges">
            Зберегти зміни
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== МОДАЛКА РЕДАГУВАННЯ БАНЕРА ==================== -->
    <div v-if="canEditProfile && isBannerModalOpen" class="modal-overlay" @click.self="isBannerModalOpen = false">
      <div class="banner-modal-box">
        <h3>Редагувати банер профілю</h3>
        <p>Вставте пряме посилання (URL) на зображення для шапки профілю:</p>
        <input
          v-model="bannerInput"
          type="url"
          placeholder="https://i.imgur.com/ваш-банер.jpg"
        />
        <div class="banner-modal-actions">
          <button type="button" class="btn-cancel" @click="isBannerModalOpen = false">
            Скасувати
          </button>
          <button type="button" class="btn-save" @click="saveProfileBanner">
            Зберегти банер
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== МОДАЛКА ДОДАВАННЯ ДОСЯГНЕННЯ ==================== -->
    <div
      v-if="canEditProfile && isAchievementModalOpen"
      class="modal-overlay"
      @click.self="isAchievementModalOpen = false"
    >
      <div class="banner-modal-box">
        <h3>Додати грамоту або свідоцтво</h3>

        <label>Назва досягнення *</label>
        <input
          v-model="achForm.title"
          type="text"
          placeholder="Наприклад: II розряд з шахів або 1 місце на чемпіонаті області"
        />

        <label>Дата / рік отримання</label>
        <input
          v-model="achForm.dateText"
          type="text"
          placeholder="Наприклад: 2026 р. або 15.05.2025"
        />

        <label>Короткий опис (необов'язково)</label>
        <textarea
          v-model="achForm.description"
          rows="2"
          placeholder="Де проходив турнір або яка кваліфікаційна комісія видала свідоцтво..."
        ></textarea>

        <label>Фото документа (JPG / PNG / WebP) *</label>
        <input
          type="file"
          accept="image/*"
          class="ach-file-input"
          @change="handleAchievementFileChange"
        />

        <div v-if="achError" class="ach-error-text">{{ achError }}</div>

        <div v-if="achForm.imageUrl" class="ach-preview-box">
          <img :src="achForm.imageUrl" alt="Попередній перегляд" />
        </div>

        <div class="banner-modal-actions">
          <button
            type="button"
            class="btn-cancel"
            @click="isAchievementModalOpen = false"
          >
            Скасувати
          </button>
          <button
            type="button"
            class="btn-save"
            :disabled="isSavingAchievement"
            @click="saveAchievement"
          >
            {{ isSavingAchievement ? 'Збереження...' : 'Зберегти' }}
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== ЛАЙТБОКС ПЕРЕГЛЯДУ ФОТО ==================== -->
    <div
      v-if="lightboxAchievement"
      class="modal-overlay ach-lightbox-overlay"
      @click.self="lightboxAchievement = null"
    >
      <div class="ach-lightbox-box">
        <button
          type="button"
          class="ach-lightbox-close"
          @click="lightboxAchievement = null"
        >
          ✕
        </button>
        <img :src="lightboxAchievement.imageUrl" :alt="lightboxAchievement.title" />
        <div class="ach-lightbox-caption">
          <strong>{{ lightboxAchievement.title }}</strong>
          <span v-if="lightboxAchievement.dateText"> • {{ lightboxAchievement.dateText }}</span>
          <p v-if="lightboxAchievement.description">{{ lightboxAchievement.description }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import {
  currentUser,
  updateUserProfile,
  addFriendByNick,
  removeFriendByNick
} from '../utils/storage.js'
import { getUserRolesList, getRoleLevel, getExtraBadgeInfo } from '../rolesConfig.js'
import { renderBbCodeHtml } from '../bbcodeParser.js'
import RichTextEditor from './RichTextEditor.vue'
import {
  forumNodes,
  forumTopics,
  forumReplies,
  profilePosts,
  usersByNick,
  allUsersList,
  initForumListeners,
  createProfilePost,
  addProfilePostComment,
  deleteProfilePost,
  updateUserBanner
} from '../forumStore.js'

const props = defineProps({
  nickname: { type: String, required: true },
  initialTab: { type: String, default: 'overview' },
  showBackToForum: { type: Boolean, default: true }
})

const emit = defineEmits([
  'close',
  'go-to-topic',
  'open-profile',
  'start-game',
  'open-puzzles',
  'open-forum'
])

const activeTab = ref(props.initialTab || 'overview')
const friendsSearch = ref('')
const saveSuccess = ref(false)

onMounted(() => {
  initForumListeners()
})

watch(
  () => [props.nickname, props.initialTab],
  ([, newTab]) => {
    activeTab.value = newTab || 'overview'
  }
)

const targetUser = computed(() => {
  const key = (props.nickname || currentUser.value?.nickname || '').toLowerCase()
  const fromStore = usersByNick.value[key]
  if (fromStore) return fromStore
  if (currentUser.value && currentUser.value.nickname?.toLowerCase() === key) {
    return currentUser.value
  }
  return {
    id: '',
    nickname: props.nickname || 'Гравець',
    elo: 1200,
    wins: 0,
    losses: 0,
    draws: 0,
    puzzlesSolved: 0,
    role: 'unranked',
    roles: ['unranked'],
    extraBadges: [],
    friends: [],
    achievements: [],
    title: '',
    realName: '',
    city: 'Україна',
    avatarUrl: '',
    bannerUrl: '',
    about: '',
    signature: '',
    reactions: 0,
    points: 10
  }
})

const resolvedAvatar = computed(() => {
  if (targetUser.value.avatarUrl) return targetUser.value.avatarUrl

  const nickLower = targetUser.value.nickname?.toLowerCase()
  if (!nickLower) return ''

  const fromWall = profilePosts.value.find(
    (p) => p.author?.toLowerCase() === nickLower && p.authorAvatar
  )
  if (fromWall) return fromWall.authorAvatar

  const fromTopic = forumTopics.value.find(
    (t) => t.author?.toLowerCase() === nickLower && t.authorAvatar
  )
  if (fromTopic) return fromTopic.authorAvatar

  const fromReply = forumReplies.value.find(
    (r) => r.author?.toLowerCase() === nickLower && r.authorAvatar
  )
  if (fromReply) return fromReply.authorAvatar

  return ''
})

const userRoles = computed(() => getUserRolesList(targetUser.value))
const extraBadges = computed(() =>
  (targetUser.value.extraBadges || []).map((id) => getExtraBadgeInfo(id)).filter(Boolean)
)

const myLevel = computed(() => getRoleLevel(currentUser.value))
const isOwnProfile = computed(() => {
  if (!currentUser.value?.nickname || !targetUser.value.nickname) return false
  return currentUser.value.nickname.trim().toLowerCase() === targetUser.value.nickname.trim().toLowerCase()
})
const isCurrentUserMuted = computed(() =>
  Boolean(currentUser.value?.muteUntil && currentUser.value.muteUntil > Date.now())
)

const canEditProfile = computed(() => Boolean(isOwnProfile.value))

const isFriendWithTarget = computed(() => {
  if (!currentUser.value || isOwnProfile.value) return false
  const myFriends = Array.isArray(currentUser.value.friends) ? currentUser.value.friends : []
  return myFriends.includes(targetUser.value.nickname?.toLowerCase())
})

const toggleFriendStatus = async () => {
  if (!currentUser.value || isOwnProfile.value) return
  if (isFriendWithTarget.value) {
    await removeFriendByNick(targetUser.value.nickname)
  } else {
    await addFriendByNick(targetUser.value.nickname)
  }
}

const bannerStyle = computed(() => {
  if (targetUser.value.bannerUrl) {
    return {
      backgroundImage: `url(${targetUser.value.bannerUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center'
    }
  }
  return {
    background: 'linear-gradient(125deg, #2b2926 0%, #374b26 55%, #1a1917 100%)'
  }
})

const rapidElo = computed(() => targetUser.value.elo || 1200)
const blitzElo = computed(() => Math.max(400, (targetUser.value.elo || 1200) - 55))
const puzzleElo = computed(() => 1200 + (targetUser.value.puzzlesSolved || 0) * 15)
const totalGames = computed(
  () => (targetUser.value.wins || 0) + (targetUser.value.losses || 0) + (targetUser.value.draws || 0)
)

const userAchievements = computed(() =>
  Array.isArray(targetUser.value.achievements) ? targetUser.value.achievements : []
)

const tabs = computed(() => [
  { id: 'overview', label: 'Огляд' },
  { id: 'wall', label: `Записи профілю (${userWallPosts.value.length})` },
  { id: 'achievements', label: `Досягнення (${userAchievements.value.length})` },
  { id: 'stats', label: 'Статистика' },
  { id: 'posts', label: `Публікації (${allUserPosts.value.length})` },
  { id: 'friends', label: `Друзі (${communityFriends.value.length})` },
  { id: 'awards', label: 'Нагороди' }
])

// Тільки реально додані друзі
const communityFriends = computed(() => {
  const friendNicks = Array.isArray(targetUser.value.friends) ? targetUser.value.friends : []
  const q = friendsSearch.value.trim().toLowerCase()
  return allUsersList.value
    .filter((u) => friendNicks.includes(u.nickname?.toLowerCase()))
    .filter((u) => !q || u.nickname?.toLowerCase().includes(q) || (u.realName || '').toLowerCase().includes(q))
})

// Пошук нових гравців для додавання в друзі
const searchedGlobalUsers = computed(() => {
  const q = friendsSearch.value.trim().toLowerCase()
  if (!q) return []
  const selfLower = currentUser.value?.nickname?.toLowerCase()
  const myFriends = Array.isArray(currentUser.value?.friends) ? currentUser.value.friends : []
  return allUsersList.value.filter(
    (u) =>
      u.nickname?.toLowerCase() !== selfLower &&
      !myFriends.includes(u.nickname?.toLowerCase()) &&
      (u.nickname?.toLowerCase().includes(q) || (u.realName || '').toLowerCase().includes(q))
  )
})

const awardsList = computed(() => [
  {
    id: 'elo1200',
    title: `Рапід ${rapidElo.value}`,
    icon: '⏱️',
    color: '#81b64c',
    count: Math.max(1, targetUser.value.wins || 1)
  },
  {
    id: 'puzzles',
    title: `Задачі ${puzzleElo.value}`,
    icon: '🧩',
    color: '#f59e0b',
    count: Math.max(1, targetUser.value.puzzlesSolved || 1)
  },
  {
    id: 'knight',
    title: 'Вбивчий кінь',
    icon: '♞',
    color: '#ef4444',
    count: 1
  },
  {
    id: 'member',
    title: 'Учасник Chess.ua',
    icon: '🇺🇦',
    color: '#3b82f6',
    count: 1
  }
])

const isEditModalOpen = ref(false)
const editForm = reactive({
  realName: '',
  city: '',
  title: '',
  avatarUrl: '',
  about: '',
  signature: ''
})

const openEditModal = () => {
  if (!canEditProfile.value) return
  editForm.realName = targetUser.value.realName || ''
  editForm.city = targetUser.value.city || ''
  editForm.title = targetUser.value.title || ''
  editForm.avatarUrl = resolvedAvatar.value || ''
  editForm.about = targetUser.value.about || ''
  editForm.signature = targetUser.value.signature || ''
  isEditModalOpen.value = true
}

const saveProfileChanges = async () => {
  if (!canEditProfile.value) {
    isEditModalOpen.value = false
    return
  }
  await updateUserProfile({
    realName: editForm.realName.trim(),
    city: editForm.city.trim(),
    title: editForm.title.trim(),
    avatarUrl: editForm.avatarUrl.trim(),
    about: editForm.about.trim(),
    signature: editForm.signature.trim()
  })
  isEditModalOpen.value = false
  saveSuccess.value = true
  setTimeout(() => {
    saveSuccess.value = false
  }, 2500)
}

const isBannerModalOpen = ref(false)
const bannerInput = ref('')
watch(isBannerModalOpen, (opened) => {
  if (opened && canEditProfile.value) {
    bannerInput.value = targetUser.value.bannerUrl || ''
  } else {
    isBannerModalOpen.value = false
  }
})

const saveProfileBanner = async () => {
  if (!canEditProfile.value || !targetUser.value.id) {
    isBannerModalOpen.value = false
    return
  }
  await updateUserBanner(targetUser.value.id, bannerInput.value)
  isBannerModalOpen.value = false
}

// ==================== ДОСЯГНЕННЯ (ІЗ ЗАВАНТАЖЕННЯМ НА IMGBB) ====================
const IMGBB_API_KEY = import.meta.env.VITE_IMGBB_API_KEY

const isAchievementModalOpen = ref(false)
const isSavingAchievement = ref(false)
const achError = ref('')
const lightboxAchievement = ref(null)
const selectedAchFile = ref(null)

const achForm = reactive({
  title: '',
  dateText: '',
  description: '',
  imageUrl: '' // локальне прев'ю до збереження
})

const openAchievementModal = () => {
  if (!canEditProfile.value) return
  achForm.title = ''
  achForm.dateText = ''
  achForm.description = ''
  achForm.imageUrl = ''
  selectedAchFile.value = null
  achError.value = ''
  isAchievementModalOpen.value = true
}

const handleAchievementFileChange = (event) => {
  const file = event.target.files?.[0]
  if (!file) return
  achError.value = ''

  if (!file.type.startsWith('image/')) {
    achError.value = 'Будь ласка, оберіть файл зображення (JPG, PNG, WebP).'
    return
  }

  // Ліміт ImgBB для безкоштовних акаунтів — 32 МБ
  if (file.size > 32 * 1024 * 1024) {
    achError.value = 'Файл занадто великий (максимум 32 МБ).'
    return
  }

  selectedAchFile.value = file
  achForm.imageUrl = URL.createObjectURL(file)
}

const uploadImageToImgBB = async (file) => {
  if (!IMGBB_API_KEY) {
    throw new Error('Не вказано VITE_IMGBB_API_KEY у налаштуваннях.')
  }

  const formData = new FormData()
  formData.append('image', file)

  const response = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
    method: 'POST',
    body: formData
  })

  const data = await response.json()
  if (!response.ok || !data?.success) {
    throw new Error(data?.error?.message || 'Помилка завантаження на ImgBB.')
  }

  return data.data.url
}

const saveAchievement = async () => {
  if (!canEditProfile.value) return
  if (!achForm.title.trim()) {
    achError.value = 'Введіть назву досягнення.'
    return
  }
  if (!selectedAchFile.value) {
    achError.value = 'Оберіть фото грамоти або свідоцтва.'
    return
  }

  isSavingAchievement.value = true
  achError.value = ''

  try {
    const uploadedUrl = await uploadImageToImgBB(selectedAchFile.value)

    const newItem = {
      id: 'ach-' + Date.now(),
      title: achForm.title.trim(),
      dateText: achForm.dateText.trim(),
      description: achForm.description.trim(),
      imageUrl: uploadedUrl,
      createdAt: Date.now()
    }
    const updated = [newItem, ...userAchievements.value]
    await updateUserProfile({ achievements: updated })

    isAchievementModalOpen.value = false
    selectedAchFile.value = null
    saveSuccess.value = true
    setTimeout(() => {
      saveSuccess.value = false
    }, 2500)
  } catch (err) {
    achError.value = err.message || 'Помилка збереження. Спробуйте ще раз.'
  } finally {
    isSavingAchievement.value = false
  }
}

const deleteAchievement = async (id) => {
  if (!canEditProfile.value) return
  const updated = userAchievements.value.filter((item) => item.id !== id)
  await updateUserProfile({ achievements: updated })
}

const userWallPosts = computed(() => {
  const key = targetUser.value.nickname.toLowerCase()
  return profilePosts.value.filter((p) => p.targetNickLower === key)
})

const wallPostText = ref('')
const handlePublishWallPost = async () => {
  if (!currentUser.value || isCurrentUserMuted.value || !wallPostText.value.trim()) return
  await createProfilePost({
    targetNickLower: targetUser.value.nickname.toLowerCase(),
    authorNickname: currentUser.value.nickname,
    authorAvatar: currentUser.value.avatarUrl || resolvedAvatar.value || '',
    authorRole: currentUser.value.role || 'unranked',
    content: wallPostText.value
  })
  wallPostText.value = ''
}

const canDeleteWallPost = (post) => {
  if (!currentUser.value) return false
  if (myLevel.value >= 10 || isOwnProfile.value) return true
  return post.author?.toLowerCase() === currentUser.value.nickname?.toLowerCase()
}

const commentInputs = reactive({})
const handleSendComment = async (postId) => {
  const text = commentInputs[postId]
  if (!text || !text.trim() || !currentUser.value) return
  await addProfilePostComment(postId, {
    authorNickname: currentUser.value.nickname,
    authorAvatar: currentUser.value.avatarUrl || resolvedAvatar.value || '',
    text
  })
  commentInputs[postId] = ''
}

const allUserPosts = computed(() => {
  const nickLower = targetUser.value.nickname.toLowerCase()
  const list = []

  for (const t of forumTopics.value) {
    if (t.author?.toLowerCase() === nickLower) {
      const node = forumNodes.value.find((n) => n.id === t.nodeId)
      list.push({
        uid: 'topic-' + t.id,
        type: 'topic',
        topicId: t.id,
        topicTitle: t.title,
        prefix: t.prefix || '',
        content: t.content,
        dateText: t.dateText,
        nodeTitle: node?.title || 'Форум'
      })
    }
  }

  for (const r of forumReplies.value) {
    if (r.author?.toLowerCase() === nickLower) {
      const parentTopic = forumTopics.value.find((t) => t.id === r.topicId)
      if (parentTopic) {
        const node = forumNodes.value.find((n) => n.id === parentTopic.nodeId)
        list.push({
          uid: 'reply-' + r.id,
          type: 'reply',
          topicId: parentTopic.id,
          topicTitle: parentTopic.title,
          prefix: parentTopic.prefix || '',
          content: r.content,
          dateText: r.dateText,
          nodeTitle: node?.title || 'Форум'
        })
      }
    }
  }

  return list
})

const handleOpenTopic = (topicId) => {
  emit('go-to-topic', topicId)
  emit('open-forum')
}

const getLiveAvatar = (nick, fallback = '') => {
  if (!nick) return fallback
  return usersByNick.value[nick.toLowerCase()]?.avatarUrl || fallback
}

const stripBbCodes = (str) => {
  if (!str) return ''
  return str.replace(/\[\/?[A-Z0-9=#'"\s-]+\]/gi, '').slice(0, 220)
}

const getPrefixClass = (prefix) => {
  if (prefix === 'Важливо' || prefix === 'Відмовлено') return 'prefix-red'
  if (prefix === 'База знань' || prefix === 'Схвалено') return 'prefix-green'
  if (prefix === 'Розглянуто') return 'prefix-lime'
  if (prefix === 'На розгляд') return 'prefix-orange'
  if (prefix === 'В очікуванні') return 'prefix-gray'
  return 'prefix-blue'
}
</script>

<style scoped>
.unified-profile-page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 20px 20px 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #ffffff;
}

.profile-nav-bar {
  display: flex;
  align-items: center;
}

.btn-back-forum {
  background: #262421;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.btn-back-forum:hover {
  border-color: #81b64c;
  color: #ffffff;
}

.profile-hero-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  overflow: hidden;
}

.profile-banner-strip {
  height: 130px;
  position: relative;
}

.banner-gradient-mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, rgba(26, 25, 23, 0.1) 0%, rgba(38, 36, 33, 0.98) 100%);
}

.btn-edit-banner {
  position: absolute;
  top: 12px;
  right: 14px;
  z-index: 2;
  background: rgba(26, 25, 23, 0.85);
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 6px 11px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.btn-edit-banner:hover {
  border-color: #81b64c;
}

.profile-hero-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 20px;
  padding: 0 24px 18px;
  margin-top: -54px;
  position: relative;
  z-index: 2;
  flex-wrap: wrap;
}

.profile-hero-left {
  display: flex;
  align-items: flex-end;
  gap: 20px;
  flex-wrap: wrap;
}

.profile-avatar-box {
  width: 116px;
  height: 116px;
  border-radius: 10px;
  background: #312e2b;
  border: 3px solid #262421;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.profile-avatar-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-letter {
  font-size: 46px;
  font-weight: 900;
  color: #81b64c;
}

.profile-nick-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-nick {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
}

.ua-flag {
  font-size: 20px;
}

.inline-badge {
  width: auto !important;
  padding: 3px 10px !important;
}

.profile-sub-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 5px;
  font-size: 13.5px;
  color: #bababa;
}

.location-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #989795;
}

.profile-rank-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  font-size: 13px;
  color: #989795;
}

.inline-edit-ico {
  background: none;
  border: none;
  color: #989795;
  cursor: pointer;
}

.inline-edit-ico:hover {
  color: #ffffff;
}

.profile-meta-stats {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-top: 10px;
  font-size: 12px;
  color: #989795;
}

.profile-meta-stats strong {
  color: #e5e7eb;
}

.online-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #81b64c;
  font-weight: 700;
}

.dot-online {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #81b64c;
}

.hero-guest-actions,
.friend-row-btns {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-edit-profile {
  background: #312e2b;
  color: #e5e7eb;
  border: 1px solid #45423e;
  padding: 8px 15px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.btn-edit-profile:hover {
  background: #3d3935;
  color: #ffffff;
}

.is-friend-btn {
  border-color: #81b64c;
  color: #a3e635;
}

.save-toast {
  background: rgba(129, 182, 76, 0.2);
  border: 1px solid #81b64c;
  color: #a3e635;
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
}

.profile-tabs-bar {
  display: flex;
  background: #1e1d1a;
  border-top: 1px solid #312e2b;
  padding: 0 16px;
  overflow-x: auto;
}

.profile-tab-btn {
  background: none;
  border: none;
  border-bottom: 3px solid transparent;
  color: #989795;
  padding: 13px 16px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.profile-tab-btn:hover {
  color: #ffffff;
}

.profile-tab-btn.active {
  color: #ffffff;
  border-bottom-color: #81b64c;
}

.profile-grid {
  display: grid;
  grid-template-columns: 1fr 285px;
  gap: 16px;
}

.profile-col-main {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.rating-cards-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.rating-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 14px;
  cursor: pointer;
  transition: border-color 0.16s;
}

.rating-card:hover {
  border-color: #81b64c;
}

.rc-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.rc-icon {
  font-size: 24px;
}

.rc-label {
  font-size: 12px;
  color: #989795;
  font-weight: 700;
}

.rc-value-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.rc-val {
  font-size: 22px;
  font-weight: 900;
}

.rc-delta {
  font-size: 12px;
  font-weight: 800;
  color: #81b64c;
}

.sparkline {
  width: 100%;
  height: 28px;
}

.panel-box {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 16px 18px;
}

.panel-box-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.panel-box-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.link-more {
  background: none;
  border: none;
  color: #989795;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.link-more:hover {
  color: #ffffff;
}

.daily-empty-banner {
  background: #1e1d1a;
  border-radius: 6px;
  padding: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  font-size: 13.5px;
  color: #bababa;
  flex-wrap: wrap;
}

.btn-play-green-sm {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 7px 15px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.btn-play-green-sm:hover {
  background: #95bb4a;
}

.stats-summary-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.stat-pill {
  background: #1e1d1a;
  border: 1px solid #312e2b;
  border-radius: 7px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-pill span {
  font-size: 12px;
  color: #989795;
}

.stat-pill strong {
  font-size: 20px;
  font-weight: 900;
}

.stat-pill.win strong { color: #81b64c; }
.stat-pill.loss strong { color: #ef4444; }
.stat-pill.puzzles strong { color: #fb923c; }

.about-mini-box {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #312e2b;
  font-size: 13.5px;
  color: #d1d5db;
}

.sig-preview {
  margin-top: 6px;
  font-size: 12.5px;
  color: #989795;
  font-style: italic;
}

.profile-col-side {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.side-widget {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 14px;
}

.streak-row,
.league-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}

.fire-ico,
.league-ico {
  font-size: 22px;
}

.muted-xs {
  font-size: 12px;
  color: #989795;
}

.side-widget-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 800;
  font-size: 14px;
  margin-bottom: 10px;
}

.side-widget-head small {
  color: #989795;
  margin-left: 4px;
}

.link-xs {
  background: none;
  border: none;
  color: #81b64c;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.friends-mini-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}

.friend-mini-tile {
  aspect-ratio: 1;
  border-radius: 5px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 13px;
  color: #81b64c;
  overflow: hidden;
  cursor: pointer;
}

.friend-mini-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.awards-mini-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.award-badge-card {
  background: #1e1d1a;
  border: 2px solid;
  border-radius: 8px;
  padding: 10px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.aw-ico {
  font-size: 22px;
}

.aw-cnt {
  font-size: 11px;
  font-weight: 800;
}

/* СТІНА ПРОФІЛЮ */
.xf-wall-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.wall-composer-card,
.wall-post-card {
  display: flex;
  gap: 14px;
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 16px;
}

.wall-composer-avatar,
.wall-post-avatar {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: #81b64c;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  color: #ffffff;
  overflow: hidden;
  flex-shrink: 0;
}

.wall-post-avatar {
  cursor: pointer;
}

.wall-composer-avatar img,
.wall-post-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.wall-composer-form {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wall-composer-actions {
  display: flex;
  justify-content: flex-end;
}

.btn-wall-submit {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 9px 18px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.wall-post-main {
  flex: 1;
  min-width: 0;
}

.wall-post-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.wall-post-author-line {
  display: flex;
  align-items: center;
  gap: 10px;
}

.wall-author-link {
  color: #81b64c;
  font-weight: 700;
  font-size: 14px;
  cursor: pointer;
}

.wall-post-date {
  font-size: 12px;
  color: #989795;
}

.btn-wall-delete {
  background: none;
  border: none;
  color: #e05252;
  font-size: 12px;
  cursor: pointer;
}

.wall-post-body {
  font-size: 14px;
  line-height: 1.6;
  color: #e5e7eb;
  word-break: break-word;
}

.wall-comments-list {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #312e2b;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.wall-comment-item {
  background: #1e1d1a;
  padding: 7px 11px;
  border-radius: 6px;
  font-size: 13px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.comment-date {
  margin-left: auto;
  font-size: 11px;
  color: #989795;
}

.wall-comment-form {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.wall-comment-form input {
  flex: 1;
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 8px 12px;
  color: #ffffff;
  font-size: 13px;
}

.wall-comment-form button {
  background: #312e2b;
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 0 14px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

/* СТАТИСТИКА, ПУБЛІКАЦІЇ, ДРУЗІ, НАГОРОДИ */
.chess-stats-table {
  width: 100%;
  border-collapse: collapse;
}

.chess-stats-table th,
.chess-stats-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #312e2b;
  font-size: 14px;
}

.chess-stats-table th {
  color: #989795;
  font-size: 12px;
}

.green-bold {
  color: #81b64c;
  font-weight: 900;
  font-size: 16px;
}

.xf-user-posts-section {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  overflow: hidden;
}

.posts-results-header {
  padding: 14px 18px;
  background: #1e1d1a;
  border-bottom: 1px solid #312e2b;
}

.posts-results-header h3 {
  margin: 0;
  font-size: 16px;
}

.search-result-card {
  display: flex;
  gap: 14px;
  padding: 15px 18px;
  border-bottom: 1px solid #312e2b;
  cursor: pointer;
}

.search-result-card:hover {
  background: #2c2926;
}

.sr-avatar {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  background: #1a1917;
  color: #81b64c;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.sr-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sr-body {
  flex: 1;
  min-width: 0;
}

.sr-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 5px;
}

.sr-prefix {
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 800;
}

.prefix-red { background: #dc2626; color: #fff; }
.prefix-green { background: #81b64c; color: #fff; }
.prefix-lime { background: #65a30d; color: #fff; }
.prefix-orange { background: #f59e0b; color: #111827; }
.prefix-gray { background: #e5e7eb; color: #111827; }
.prefix-blue { background: #2563eb; color: #fff; }

.sr-topic-title {
  color: #ffffff;
  font-weight: 700;
  font-size: 15px;
}

.sr-snippet {
  margin: 0 0 6px;
  font-size: 13px;
  color: #bababa;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sr-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 12px;
  color: #989795;
}

.friends-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #1e1d1a;
  border: 1px solid #312e2b;
  border-radius: 6px;
  padding: 9px 12px;
  margin-bottom: 14px;
  color: #989795;
}

.friends-search-bar input {
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  color: #ffffff;
  font-size: 13.5px;
}

.friends-full-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.global-search-list {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid #312e2b;
}

.friend-list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1e1d1a;
  padding: 10px 14px;
  border-radius: 7px;
  gap: 10px;
}

.friend-row-left {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}

.friend-row-avatar {
  width: 42px;
  height: 42px;
  border-radius: 6px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  color: #81b64c;
  overflow: hidden;
}

.friend-row-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.friend-nick {
  font-weight: 800;
  font-size: 14px;
}

.friend-elo-tag {
  color: #989795;
  font-weight: 600;
}

.awards-full-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
}

.award-full-card {
  background: #1e1d1a;
  border: 2px solid;
  border-radius: 10px;
  padding: 16px 12px;
  text-align: center;
}

.aw-full-icon {
  font-size: 36px;
  margin-bottom: 8px;
}

.aw-full-title {
  font-size: 13px;
  font-weight: 700;
}

.aw-full-badge {
  display: inline-block;
  margin-top: 6px;
  background: #312e2b;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
}

.empty-wall-box {
  background: #262421;
  border: 1px dashed #3c3a37;
  border-radius: 10px;
  padding: 32px;
  text-align: center;
  color: #989795;
  font-size: 14px;
}

/* ДОСЯГНЕННЯ (ГРАМОТИ ТА СВІДОЦТВА) */
.achievements-photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
}

.achievement-photo-card {
  background: #1e1d1a;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.ach-img-wrap {
  position: relative;
  aspect-ratio: 4 / 3;
  background: #141311;
  cursor: zoom-in;
  overflow: hidden;
}

.ach-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s ease;
}

.ach-img-wrap:hover img {
  transform: scale(1.03);
}

.ach-zoom-hint {
  position: absolute;
  bottom: 8px;
  right: 8px;
  background: rgba(0, 0, 0, 0.72);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 8px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ach-card-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
}

.ach-card-title {
  font-size: 14.5px;
  font-weight: 800;
  color: #ffffff;
}

.ach-card-date {
  font-size: 12px;
  color: #81b64c;
  font-weight: 700;
}

.ach-card-desc {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: #bababa;
  line-height: 1.4;
}

.btn-ach-delete {
  margin-top: auto;
  align-self: flex-start;
  background: transparent;
  border: 1px solid #3c3a37;
  color: #f87171;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.btn-ach-delete:hover {
  border-color: #ef4444;
  background: rgba(239, 68, 68, 0.12);
}

.ach-file-input {
  padding: 6px !important;
  font-size: 13px !important;
}

.ach-error-text {
  color: #f87171;
  font-size: 12.5px;
  font-weight: 700;
}

.ach-preview-box {
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #3c3a37;
  max-height: 180px;
  display: flex;
  justify-content: center;
  background: #141311;
}

.ach-preview-box img {
  max-width: 100%;
  max-height: 180px;
  object-fit: contain;
}

.ach-lightbox-box {
  position: relative;
  max-width: 92vw;
  max-height: 92vh;
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.ach-lightbox-box img {
  max-width: 100%;
  max-height: 75vh;
  border-radius: 8px;
  object-fit: contain;
}

.ach-lightbox-close {
  position: absolute;
  top: 8px;
  right: 10px;
  background: rgba(0, 0, 0, 0.75);
  border: 1px solid #45423e;
  color: #ffffff;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  cursor: pointer;
  font-weight: 900;
}

.ach-lightbox-caption {
  text-align: center;
  color: #e5e7eb;
  font-size: 14px;
}

.ach-lightbox-caption p {
  margin: 4px 0 0;
  color: #bababa;
  font-size: 13px;
}

/* МОДАЛКИ */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3500;
  padding: 16px;
}

.banner-modal-box {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  padding: 22px;
  width: 100%;
  max-width: 460px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.banner-modal-box h3 {
  margin: 0 0 4px;
}

.banner-modal-box label {
  font-size: 12px;
  color: #bababa;
  font-weight: 700;
}

.banner-modal-box p {
  margin: 0;
  font-size: 13px;
  color: #989795;
}

.banner-modal-box input,
.banner-modal-box textarea {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 9px 12px;
  color: #ffffff;
  font-size: 14px;
  outline: none;
}

.banner-modal-box input:focus,
.banner-modal-box textarea:focus {
  border-color: #81b64c;
}

.banner-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 6px;
}

.btn-cancel {
  background: #312e2b;
  color: #ffffff;
  border: none;
  padding: 9px 16px;
  border-radius: 6px;
  cursor: pointer;
}

.btn-save {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 9px 16px;
  border-radius: 6px;
  font-weight: 700;
  cursor: pointer;
}

@media (max-width: 880px) {
  .profile-grid {
    grid-template-columns: 1fr;
  }

  .rating-cards-row {
    grid-template-columns: 1fr;
  }

  .stats-summary-strip {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>