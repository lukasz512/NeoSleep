<template>
  <VApp class="patient-layout">
    <VMain id="main-content" class="patient-layout__main" role="main">
      <RouterView />
    </VMain>
  </VApp>
</template>

<style scoped>
.patient-layout__main {
  min-height: 100dvh;
}
</style>
