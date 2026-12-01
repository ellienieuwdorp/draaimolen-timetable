import { Sheet } from './Sheet'

export function AboutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} top="auto" label="About this app" onClose={onClose}>
      <h2 class="druk title">Unofficial timetable</h2>
      <p class="bio">
        Not affiliated with Draaimolen. Add this page to your home screen from your browser's share or menu button and it keeps working offline, even
        without signal in the forest.
      </p>
      <div class="chips">
        <a class="frost" href="https://github.com/ellienieuwdorp/draaimolen-timetable" target="_blank" rel="noopener">
          Source code on GitHub
        </a>
      </div>
      <p class="label">Made by Ellie</p>
      <div class="chips">
        <a class="frost" href="https://github.com/ellienieuwdorp" target="_blank" rel="noopener">
          GitHub
        </a>
        <a class="frost" href="https://instagram.com/_ellie_beans" target="_blank" rel="noopener">
          Instagram
        </a>
        <a class="frost" href="mailto:ellie@nieuwdorp.me">Email</a>
      </div>
      <p class="muted plug">
        I also made{' '}
        <a href="https://wavfeed.com" target="_blank" rel="noopener">
          wavfeed
        </a>
        , your Bandcamp feed as a readable list. If you use Bandcamp, you may like it.
      </p>
    </Sheet>
  )
}
