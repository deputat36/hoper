// Structured projections of already published editorial facts; not new verification.
export default {
  "schemaVersion": 1,
  "definitions": {
    "pool": {
      "label": "Бассейн",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "heated_pool": {
      "label": "Подогреваемый бассейн",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "sauna": {
      "label": "Баня",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "hammam": {
      "label": "Хамам",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "plunge_pool": {
      "label": "Купель",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure",
        "nature",
        "history"
      ]
    },
    "food": {
      "label": "Питание на месте",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure",
        "culture",
        "nature",
        "museums"
      ]
    },
    "parking": {
      "label": "Парковка",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "free_parking": {
      "label": "Бесплатная парковка",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "pets_allowed": {
      "label": "Можно с животными",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "own_tent": {
      "label": "Можно со своей палаткой",
      "group": "stay",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "nature"
      ]
    },
    "motorhome": {
      "label": "Места для автодомов",
      "group": "stay",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "nature"
      ]
    },
    "toilet": {
      "label": "Туалет",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "shower": {
      "label": "Душ",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "electricity": {
      "label": "Подключение электричества",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "nature"
      ]
    },
    "kitchen": {
      "label": "Кухня",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay"
      ]
    },
    "grill_area": {
      "label": "Зона приготовления пищи",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "fishing_allowed": {
      "label": "Разрешена рыбалка",
      "group": "water",
      "type": "boolean",
      "maxAgeDays": 30,
      "categories": [
        "stay",
        "nature",
        "leisure"
      ]
    },
    "permit_required": {
      "label": "Требуется разрешение",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 30
    },
    "guided_tours": {
      "label": "Экскурсии",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "bicycle_rental": {
      "label": "Прокат велосипедов",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "skate_rental": {
      "label": "Прокат коньков",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "leisure"
      ]
    },
    "playground": {
      "label": "Детская площадка",
      "group": "family",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "outdoor_fitness": {
      "label": "Уличные тренажёры",
      "group": "activity",
      "type": "boolean",
      "maxAgeDays": 180,
      "categories": [
        "leisure"
      ]
    },
    "gazebo": {
      "label": "Беседка",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "bike_parking": {
      "label": "Велопарковка",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "indoor_visit": {
      "label": "Посещение в помещении",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "wheelchair_access": {
      "label": "Доступный вход для кресла-коляски",
      "group": "access",
      "type": "boolean",
      "maxAgeDays": 180
    },
    "free_entry": {
      "label": "Бесплатный вход",
      "group": "price",
      "type": "boolean",
      "maxAgeDays": 90
    },
    "day_visit": {
      "label": "Дневное посещение без ночёвки",
      "group": "stay",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "stay",
        "leisure"
      ]
    },
    "distance_km": {
      "label": "Протяжённость",
      "group": "activity",
      "type": "number",
      "unit": "км",
      "min": 0.001,
      "max": 10000,
      "maxAgeDays": 365,
      "categories": [
        "nature"
      ]
    },
    "beds": {
      "label": "Спальных мест",
      "group": "stay",
      "type": "integer",
      "unit": "мест",
      "min": 1,
      "max": 10000,
      "maxAgeDays": 90,
      "categories": [
        "stay"
      ]
    },
    "lodging_available": {
      "label": "Возможен ночлег",
      "group": "comfort",
      "type": "boolean",
      "maxAgeDays": 90,
      "categories": [
        "leisure"
      ]
    }
  },
  "records": {
    "kalinino-solnechny": {
      "pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "visit-spa-rules",
          "text": "Комплекс описывает крытую термальную зону и подогреваемый открытый бассейн. Условия доступа зависят от тарифа.",
          "checked": "2026-11-29"
        },
        "condition": "Условия доступа зависят от тарифа."
      },
      "heated_pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "visit-spa-rules",
          "text": "Комплекс описывает крытую термальную зону и подогреваемый открытый бассейн. Условия доступа зависят от тарифа.",
          "checked": "2026-11-29"
        },
        "condition": "Условия доступа зависят от тарифа."
      },
      "day_visit": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "format",
          "source": "visit-spa-rules",
          "text": "На странице СПА комплекса предусмотрено платное дневное посещение без проживания. Актуальные тарифы и наличие мест сверяйте на выбранную дату.",
          "checked": "2026-11-29"
        },
        "condition": "платное дневное посещение без проживания"
      }
    },
    "chigorak-lepota": {
      "pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release18-lepota",
          "text": "Комплекс предлагает русскую баню и хамам с бассейнами. Тип бани и время визита согласуйте при бронировании.",
          "checked": "2026-11-29"
        }
      },
      "sauna": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release18-lepota",
          "text": "Комплекс предлагает русскую баню и хамам с бассейнами. Тип бани и время визита согласуйте при бронировании.",
          "checked": "2026-11-29"
        }
      },
      "hammam": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release18-lepota",
          "text": "Комплекс предлагает русскую баню и хамам с бассейнами. Тип бани и время визита согласуйте при бронировании.",
          "checked": "2026-11-29"
        }
      },
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "format",
          "source": "release18-lepota",
          "text": "На сайте комплекса также указаны кафе и варианты ночлега. Условия размещения и отдельного банного визита уточняются у площадки.",
          "checked": "2026-11-29"
        }
      },
      "lodging_available": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "format",
          "source": "release18-lepota",
          "text": "На сайте комплекса также указаны кафе и варианты ночлега. Условия размещения и отдельного банного визита уточняются у площадки.",
          "checked": "2026-11-29"
        }
      }
    },
    "bsk-hoper-base": {
      "sauna": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-q-zaton",
          "text": "На сайте базы указаны кедровая баня, купель и гриль-домики. Возможность дневного визита уточняйте у базы.",
          "checked": "2026-11-29"
        }
      },
      "plunge_pool": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-q-zaton",
          "text": "На сайте базы указаны кедровая баня, купель и гриль-домики. Возможность дневного визита уточняйте у базы.",
          "checked": "2026-11-29"
        }
      },
      "grill_area": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-q-zaton",
          "text": "На сайте базы указаны кедровая баня, купель и гриль-домики. Возможность дневного визита уточняйте у базы.",
          "checked": "2026-11-29"
        }
      }
    },
    "hoper-reserve-camping": {
      "own_tent": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "hoper-stay",
          "text": "Площадка для своей палатки, столы, скамьи, туалет, дровник и кострище.",
          "checked": "2026-11-28"
        }
      },
      "toilet": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "hoper-stay",
          "text": "Площадка для своей палатки, столы, скамьи, туалет, дровник и кострище.",
          "checked": "2026-11-28"
        }
      },
      "pets_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "restrictions",
          "source": "hoper-stay",
          "text": "Рыбалка и размещение с животными запрещены. Открытый огонь запрещают при IV и V классе пожарной опасности.",
          "checked": "2026-11-28"
        }
      },
      "fishing_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "restrictions",
          "source": "hoper-stay",
          "text": "Рыбалка и размещение с животными запрещены. Открытый огонь запрещают при IV и V классе пожарной опасности.",
          "checked": "2026-11-28"
        }
      },
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Перед ночёвкой оформите разрешение на размещение в заповеднике.",
          "checked": "2026-11-30"
        }
      }
    },
    "hoper-serebryanka": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Запросите разрешение на посещение заповедника вместе с бронированием.",
          "checked": "2026-11-30"
        }
      },
      "beds": {
        "value": 6,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "hoper-stay",
          "text": "По данным заповедника, в гостевом доме шесть спальных мест в двух комнатах. Есть кухня и туалет. Проверьте наличие мест на выбранную дату.",
          "checked": "2026-11-28"
        }
      },
      "kitchen": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "hoper-stay",
          "text": "По данным заповедника, в гостевом доме шесть спальных мест в двух комнатах. Есть кухня и туалет. Проверьте наличие мест на выбранную дату.",
          "checked": "2026-11-28"
        }
      },
      "toilet": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "hoper-stay",
          "text": "По данным заповедника, в гостевом доме шесть спальных мест в двух комнатах. Есть кухня и туалет. Проверьте наличие мест на выбранную дату.",
          "checked": "2026-11-28"
        }
      },
      "pets_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "pets",
          "source": "hoper-stay",
          "text": "Размещение с домашними животными запрещено.",
          "checked": "2026-11-28"
        }
      }
    },
    "hoper-kutikha": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Запросите разрешение на посещение заповедника вместе с бронированием.",
          "checked": "2026-11-30"
        }
      },
      "pets_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "pets",
          "source": "hoper-stay",
          "text": "Размещение с домашними животными запрещено.",
          "checked": "2026-11-28"
        }
      }
    },
    "hoper-legends-trail": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-routes",
          "text": "Нужно разрешение на посещение маршрута.",
          "checked": "2026-11-30"
        }
      },
      "distance_km": {
        "value": 5,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "hoper-routes",
          "text": "5 км пешком.",
          "checked": "2026-11-30"
        }
      }
    },
    "tour-de-hoper": {
      "distance_km": {
        "value": 26,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "hoper-routes",
          "text": "26 км.",
          "checked": "2026-11-30"
        }
      },
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-permit",
          "text": "Для посещения туристических маршрутов заповедника требуется разрешение. Заявку можно оформить на официальном сайте или в визит-центре.",
          "checked": "2026-11-30"
        }
      }
    },
    "hoper-kayak-route": {
      "permit_required": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "permit",
          "source": "hoper-routes",
          "text": "Пропуск и оплату необходимо оформить заранее, не позднее чем за неделю до предполагаемого сплава. Заявка подаётся через сайт заповедника либо по электронной почте с данными старшего группы, датами, составом группы и количеством плавсредств.",
          "checked": "2026-11-30"
        }
      },
      "distance_km": {
        "value": 50,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "hoper-kayak-oopt",
          "text": "Около 50 км по реке Хопёр в границах территории заповедника.",
          "checked": "2026-11-30"
        }
      }
    },
    "varvarino-nature-museum": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "booking",
          "source": "hoper-museum",
          "text": "Экскурсию можно согласовать с отделом экологического просвещения.",
          "checked": "2026-11-28"
        }
      }
    },
    "balashov-local-museum": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "booking",
          "source": "balashov-museum-tours",
          "text": "Контакт основного здания для вопросов об экскурсии",
          "checked": "2026-11-28"
        }
      }
    },
    "povorino-local-museum": {
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "location",
          "source": "povorino-museum",
          "text": "При музее на Советской, 28А билетная площадка отмечает бесплатную парковку.",
          "checked": "2026-11-28"
        }
      },
      "free_parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "location",
          "source": "povorino-museum",
          "text": "При музее на Советской, 28А билетная площадка отмечает бесплатную парковку.",
          "checked": "2026-11-28"
        }
      }
    },
    "bsk-stay-russia": {
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "food",
          "source": "hotel-russia-visit",
          "text": "Завтрак в формате шведского стола 07:00–11:00 по данным гостиницы. Условия питания зависят от тарифа.",
          "checked": "2026-11-28"
        }
      },
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "hotel-russia-visit",
          "text": "Гостиница указывает бесплатную стоянку.",
          "checked": "2026-11-28"
        }
      },
      "free_parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "hotel-russia-visit",
          "text": "Гостиница указывает бесплатную стоянку.",
          "checked": "2026-11-28"
        }
      }
    },
    "bsk-city-park": {
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "bsk-public-park",
          "text": "В парке есть аллеи, кафе и детские, семейные и другие аттракционы. Работу конкретного аттракциона сверяйте по сезону.",
          "checked": "2026-11-28"
        }
      }
    },
    "bsk-iceberg": {
      "skate_rental": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "equipment",
          "source": "bgo-release-fc-ice-local",
          "text": "При открытии арены в феврале 2024 года работал прокат коньков. Перед визитом уточните работу проката и наличие вашего размера.",
          "checked": "2026-11-29"
        },
        "observedPeriod": "2024-02"
      }
    },
    "povorino-yubileyny-square": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "povorino-squares",
          "text": "При благоустройстве сквера на улице Свободы появились качели, детская площадка и пешеходная зона.",
          "checked": "2026-11-28"
        }
      },
      "parking": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "parking",
          "source": "povorino-squares",
          "text": "В публикации о благоустройстве указана парковка при сквере.",
          "checked": "2026-11-28"
        }
      }
    },
    "bsk-airport-square": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве сделали детскую и спортивную площадки, установили скамейки и освещение.",
          "checked": "2026-11-29"
        }
      }
    },
    "bsk-feniks-square": {
      "outdoor_fitness": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При открытии в сквере были игровое оборудование, уличные тренажёры и места для отдыха.",
          "checked": "2026-11-29"
        }
      }
    },
    "gubari-step-health": {
      "outdoor_fitness": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "equipment",
          "source": "bgo-release-gubari23",
          "text": "На момент открытия были установлены уличные тренажёры, рукоход и брусья.",
          "checked": "2026-11-29"
        }
      }
    },
    "chigorak-village-park": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве открыли детскую игровую зону и площадку для сельских мероприятий.",
          "checked": "2026-11-29"
        }
      }
    },
    "ulyanovka-ulyana-square": {
      "bike_parking": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве сделали сцену, прогулочную зону, велопарковку и беседки.",
          "checked": "2026-11-29"
        }
      },
      "gazebo": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "bgo-release-fc-parks-2022",
          "text": "При благоустройстве сделали сцену, прогулочную зону, велопарковку и беседки.",
          "checked": "2026-11-29"
        }
      }
    },
    "bsk-prokhorovsky-square": {
      "playground": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "release16-prok-landscaping",
          "text": "В 2022 году РИА «Воронеж» описывало в сквере скамейки, детские игровые зоны и фигуры сказочных персонажей.",
          "checked": "2026-11-29"
        },
        "observedPeriod": "2022"
      }
    },
    "makhrovka-health-park": {
      "outdoor_fitness": {
        "value": true,
        "status": "historical",
        "evidence": {
          "fact": "facilities",
          "source": "release18-bgo-parks",
          "text": "По сообщению об открытии, площадку оборудовали турниками и тренажёрами.",
          "checked": "2026-11-29"
        }
      }
    },
    "hoper-reserve-hotel": {
      "kitchen": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "hoper-stay",
          "text": "Есть кухня и общая зона отдыха. Заповедник сообщает, что Wi-Fi отсутствует.",
          "checked": "2026-11-28"
        }
      },
      "pets_allowed": {
        "value": false,
        "status": "reported",
        "evidence": {
          "fact": "pets",
          "source": "hoper-stay",
          "text": "По правилам гостиницы размещение с домашними животными закрыто.",
          "checked": "2026-11-28"
        }
      }
    },
    "povorino-stay": {
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "hotel-povorino",
          "text": "На странице гостиницы указана бесплатная стоянка для гостей.",
          "checked": "2026-11-28"
        }
      },
      "free_parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "hotel-povorino",
          "text": "На странице гостиницы указана бесплатная стоянка для гостей.",
          "checked": "2026-11-28"
        }
      }
    },
    "hoper-ecosystems-tour": {
      "distance_km": {
        "value": 50,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "hoper-routes",
          "text": "50 км на экскурсионном автомобиле.",
          "checked": "2026-11-30"
        }
      }
    },
    "hoper-russian-desman-trail": {
      "distance_km": {
        "value": 0.78,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "hoper-routes",
          "text": "780 м по описанию заповедника.",
          "checked": "2026-11-30"
        }
      }
    },
    "lomovskoy-eco-trail": {
      "distance_km": {
        "value": 5,
        "status": "reported",
        "evidence": {
          "fact": "distance",
          "source": "lomy-trail",
          "text": "5 км по описанию Дирекции ООПТ.",
          "checked": "2026-11-28"
        }
      },
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "format",
          "source": "lomy-trail",
          "text": "Можно пройти самостоятельно с картой и аудиогидом или с экскурсоводом.",
          "checked": "2026-11-28"
        }
      }
    },
    "tambov-ivanovka-rachmaninov": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "booking",
          "source": "ivanovka-faq",
          "text": "Порядок записи на экскурсию и телефоны есть в справке для посетителей.",
          "checked": "2026-11-28"
        }
      }
    },
    "balashov-dyakov-house": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "exhibition",
          "source": "dyakov",
          "text": "Обзорная экскурсия посвящена истории дома и деталям его архитектуры.",
          "checked": "2026-11-28"
        }
      }
    },
    "novohopersk-museum": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "contacts",
          "source": "novohop-contact",
          "text": "Музей и заказ экскурсий",
          "checked": "2026-11-28"
        }
      }
    },
    "tambov-olshanka-museum": {
      "guided_tours": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "booking",
          "source": "olshanka-groups",
          "text": "Запись на экскурсию в отделе в селе Красное Знамя",
          "checked": "2026-11-28"
        }
      }
    },
    "balashov-stay-kozyr": {
      "food": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "food",
          "source": "nov29-kozyr",
          "text": "Комплекс предлагает питание в ресторане по заказу. Завтрак можно заказать дополнительно.",
          "checked": "2026-11-29"
        }
      },
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "nov29-kozyr",
          "text": "По данным комплекса, проживание включает стоянку с охраной и видеонаблюдением.",
          "checked": "2026-11-29"
        }
      }
    },
    "balashov-stay-zefir": {
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "nov29-zefir-map",
          "text": "В карточке гостевого дома указана открытая парковка. Условия и наличие свободных мест уточняйте при бронировании.",
          "checked": "2026-11-29"
        }
      },
      "kitchen": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "rooms",
          "source": "release120-zefir-arrival",
          "text": "По данным гостевого дома, в каждом номере есть оборудованная кухня, санузел, кондиционер и отдельный вход. Оснащение выбранного номера уточняйте при бронировании.",
          "checked": "2026-12-03"
        }
      },
      "grill_area": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release120-zefir-arrival",
          "text": "Владелец перечисляет мангальную зону, детскую игровую площадку, тренажёрный зал, прачечную и Wi-Fi. Уточняйте доступность услуг на свои даты.",
          "checked": "2026-12-03"
        }
      },
      "playground": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "release120-zefir-arrival",
          "text": "Владелец перечисляет мангальную зону, детскую игровую площадку, тренажёрный зал, прачечную и Wi-Fi. Уточняйте доступность услуг на свои даты.",
          "checked": "2026-12-03"
        }
      }
    },
    "makashevka-dvoriki": {
      "sauna": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "nov29-dvoriki-yandex",
          "text": "На Яндекс Путешествиях перечислены русская баня, зона барбекю и детская площадка. Уточните работу услуг на свои даты.",
          "checked": "2026-11-29"
        }
      },
      "grill_area": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "nov29-dvoriki-yandex",
          "text": "На Яндекс Путешествиях перечислены русская баня, зона барбекю и детская площадка. Уточните работу услуг на свои даты.",
          "checked": "2026-11-29"
        }
      },
      "playground": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "nov29-dvoriki-yandex",
          "text": "На Яндекс Путешествиях перечислены русская баня, зона барбекю и детская площадка. Уточните работу услуг на свои даты.",
          "checked": "2026-11-29"
        }
      },
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "nov29-dvoriki-yandex",
          "text": "Яндекс Путешествия указывают парковку на территории. Условия въезда и стоимость уточняйте у базы.",
          "checked": "2026-11-29"
        }
      },
      "kitchen": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "food",
          "source": "nov29-dvoriki-catalog",
          "text": "Каталог турбаз указывает общую кухню, где гости могут готовить из своих продуктов. Меню и возможность заказа питания уточняйте у базы.",
          "checked": "2026-11-29"
        }
      }
    },
    "uvarovo-stay": {
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "nov29-uvarovo-map",
          "text": "В карточке World Hotel по этому адресу указана парковка. Платность и условия въезда уточняйте у гостиницы.",
          "checked": "2026-11-29"
        }
      }
    },
    "bsk-stay-luch": {
      "pets_allowed": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "pets",
          "source": "nov29-luch-tutu",
          "text": "В разделе вопросов Туту указано, что мотель принимает гостей с питомцами. Условия и доплату согласуйте с администрацией.",
          "checked": "2026-11-29"
        }
      }
    },
    "repnoe-slyudyanochka": {
      "sauna": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "c04-slyudyanochka-facilities",
          "text": "На сайте описаны восемь домиков, беседки, баня и детская площадка. Уточняйте доступность услуг на дату поездки.",
          "checked": "2026-12-02"
        }
      },
      "gazebo": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "c04-slyudyanochka-facilities",
          "text": "На сайте описаны восемь домиков, беседки, баня и детская площадка. Уточняйте доступность услуг на дату поездки.",
          "checked": "2026-12-02"
        }
      },
      "playground": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "c04-slyudyanochka-facilities",
          "text": "На сайте описаны восемь домиков, беседки, баня и детская площадка. Уточняйте доступность услуг на дату поездки.",
          "checked": "2026-12-02"
        }
      },
      "parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "c04-slyudyanochka-facilities",
          "text": "На сайте заявлена бесплатная парковка.",
          "checked": "2026-12-02"
        }
      },
      "free_parking": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "parking",
          "source": "c04-slyudyanochka-facilities",
          "text": "На сайте заявлена бесплатная парковка.",
          "checked": "2026-12-02"
        }
      },
      "lodging_available": {
        "value": true,
        "status": "reported",
        "evidence": {
          "fact": "facilities",
          "source": "c04-slyudyanochka-facilities",
          "text": "На сайте описаны восемь домиков, беседки, баня и детская площадка. Уточняйте доступность услуг на дату поездки.",
          "checked": "2026-12-02"
        }
      }
    }
  }
};
